// Runs against the local Supabase stack (npm run db:start), or a live project when asked (see below). Creates throwaway users and deletes them afterwards.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.loadEnvFile(process.env.DB_TEST_ENV || ".env.local");
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
// A live project only on purpose: DB_TEST_REMOTE=1 with DB_TEST_ENV pointing at its keys. Test users are removed afterwards.
if (!/127\.0\.0\.1|localhost/.test(URL) && process.env.DB_TEST_REMOTE !== "1") throw new Error("Database tests only run against a local Supabase");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, opts);
const anon = createClient(URL, ANON, opts);
type U = { id: string; db: SupabaseClient };
const users: U[] = [];
const groups: string[] = [];
async function user(name: string): Promise<U> {
  const email = `test-${randomUUID()}@example.test`, password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
  if (error) throw error;
  const db = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false, storageKey: email } });
  await db.auth.signInWithPassword({ email, password });
  const u = { id: data.user!.id, db };
  users.push(u);
  return u;
}
const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as NonNullable<T>; };

let ada: U, bora: U, cem: U, gid: string, gid2: string, trip: string, trip2: string;
let tr: Record<string, string> = {};
let outsider: string;

beforeAll(async () => {
  [ada, bora, cem] = [await user("Ada"), await user("Bora"), await user("Cem")];
  gid = ok(await ada.db.rpc("create_group", { p_name: "A" }));
  gid2 = ok(await cem.db.rpc("create_group", { p_name: "B" }));
  groups.push(gid, gid2);
  const inv = ok(await ada.db.from("group_invites").insert({ group_id: gid, max_uses: 1 }).select().single());
  expect(ok(await anon.rpc("invite_preview", { p_code: inv.code })).name).toBe("A");
  expect(ok(await bora.db.rpc("join_group", { p_code: inv.code }))).toBe(gid);
  expect((await cem.db.rpc("join_group", { p_code: inv.code })).error?.message).toContain("invite_invalid");
  tr = Object.fromEntries(ok(await ada.db.from("travelers").select("id,name").eq("group_id", gid)).map((t) => [t.name, t.id]));
  outsider = ok(await cem.db.from("travelers").select("id").eq("group_id", gid2).single()).id;
  const mk = (g: string, t: string[]) => ({ p: { group_id: g, name: "T", start_date: "2027-07-01", end_date: "2027-07-05", currency: "TRY", travelers: t, destinations: [{ city: "Girne", country: "KKTC" }] } });
  trip = ok(await ada.db.rpc("create_trip", mk(gid, Object.values(tr))));
  trip2 = ok(await cem.db.rpc("create_trip", mk(gid2, [outsider])));
});
afterAll(async () => {
  for (const g of groups) { const { error } = await admin.from("groups").delete().eq("id", g); expect(error).toBeNull(); }
  for (const u of users) await admin.auth.admin.deleteUser(u.id);
});

const expense = (o: object = {}) => ({ p: { trip_id: trip, title: "Yemek", amount: 100, currency: "TRY", paid_by: tr.Ada, shares: [{ traveler_id: tr.Ada, amount: 50 }, { traveler_id: tr.Bora, amount: 50 }], ...o } });

describe("tenant isolation", () => {
  it("signed-out visitors read nothing", async () => {
    for (const t of ["profiles", "groups", "trips", "expenses", "documents", "app_secrets"]) expect((await anon.from(t).select("*")).data ?? []).toEqual([]);
  });
  it("another group sees no rows in any table", async () => {
    ok(await ada.db.rpc("save_expense", expense()));
    for (const t of ["trips", "trip_destinations", "trip_participants", "expenses", "expense_shares", "travelers", "group_members"]) {
      const rows = ok(await cem.db.from(t).select("*")) as Record<string, unknown>[];
      expect(rows.filter((r) => r.trip_id === trip || r.group_id === gid || r.id === trip), t).toEqual([]);
    }
    expect((await cem.db.from("profiles").select("id").eq("id", ada.id)).data).toEqual([]);
  });
  it("another group cannot write into the trip", async () => {
    expect((await cem.db.from("hotels").insert({ trip_id: trip, name: "x" })).error).not.toBeNull();
    expect((await cem.db.rpc("save_expense", expense())).error).not.toBeNull();
    expect((await cem.db.from("trips").update({ name: "hacked" }).eq("id", trip).select()).data).toEqual([]);
    expect((await cem.db.from("group_members").insert({ group_id: gid, user_id: cem.id })).error).not.toBeNull();
  });
  it("travelers of another group cannot be referenced", async () => {
    expect((await ada.db.from("trip_participants").insert({ trip_id: trip, traveler_id: outsider })).error?.message).toContain("traveler_not_in_group");
    expect((await cem.db.from("trip_participants").insert({ trip_id: trip2, traveler_id: tr.Ada })).error?.message).toContain("traveler_not_in_group");
  });
});

describe("privileges", () => {
  it("users cannot promote themselves or read secrets", async () => {
    expect((await bora.db.from("profiles").update({ is_platform_admin: true }).eq("id", bora.id)).error).not.toBeNull();
    expect((await bora.db.from("group_members").update({ role: "admin" }).eq("user_id", bora.id).select()).data).toEqual([]);
    expect((await ada.db.from("groups").update({ plan_id: "premium" }).eq("id", gid)).error).not.toBeNull();
    expect((await ada.db.from("app_secrets").select("*")).error).not.toBeNull();
    expect((await ada.db.rpc("generate_reminders")).error).not.toBeNull();
    expect((await ada.db.rpc("notify_group", { gid, tid: null, ntype: "x", d: {}, l: "", skip: null })).error).not.toBeNull();
  });
  it("members cannot post announcements; the last admin cannot leave", async () => {
    expect((await bora.db.from("announcements").insert({ group_id: gid, title: "x" })).error).not.toBeNull();
    expect((await ada.db.from("group_members").delete().eq("group_id", gid).eq("user_id", ada.id)).error?.message).toContain("last_admin");
  });
});

describe("membership", () => {
  it("only admins add people by email, and everyone concerned is notified", async () => {
    const dan = await user("Dan"), { data: { user: du } } = await admin.auth.admin.getUserById(dan.id);
    expect((await bora.db.rpc("add_member_by_email", { p_group: gid, p_email: du!.email })).error?.message).toContain("not_allowed");
    expect((await cem.db.rpc("add_member_by_email", { p_group: gid, p_email: du!.email })).error?.message).toContain("not_allowed");
    expect(ok(await ada.db.rpc("add_member_by_email", { p_group: gid, p_email: "nobody-" + randomUUID() + "@example.test" }))).toBe("not_found");
    expect(ok(await ada.db.rpc("add_member_by_email", { p_group: gid, p_email: du!.email!.toUpperCase() }))).toBe("added");
    expect(ok(await ada.db.rpc("add_member_by_email", { p_group: gid, p_email: du!.email }))).toBe("already");
    expect(ok(await dan.db.from("notifications").select("type").eq("type", "member_added")).length).toBe(1);
    expect(ok(await bora.db.from("notifications").select("type").eq("type", "member_joined").eq("group_id", gid)).length).toBeGreaterThan(0);
    ok(await ada.db.from("group_members").delete().eq("group_id", gid).eq("user_id", dan.id));
    expect(ok(await dan.db.from("notifications").select("type,group_id").eq("type", "member_removed"))).toEqual([{ type: "member_removed", group_id: null }]);
    expect(ok(await dan.db.from("groups").select("id").eq("id", gid))).toEqual([]);
  });
});

describe("finance rules", () => {
  it("rejects shares that do not add up", async () => {
    expect((await ada.db.rpc("save_expense", expense({ shares: [{ traveler_id: tr.Ada, amount: 99 }] }))).error?.message).toContain("shares_mismatch");
    const id = ok(await ada.db.rpc("save_expense", expense()));
    expect((await ada.db.from("expense_shares").update({ amount_base: 1 }).eq("expense_id", id).eq("traveler_id", tr.Ada)).error?.message).toContain("shares_mismatch");
    expect((await bora.db.from("expenses").delete().eq("id", id).select()).data).toEqual([]); // someone else's
  });
  it("converts foreign currency into the trip currency", async () => {
    const id = ok(await ada.db.rpc("save_expense", expense({ amount: 10, currency: "EUR", rate: 50, shares: [{ traveler_id: tr.Bora, amount: 500 }] })));
    expect(Number(ok(await ada.db.from("expenses").select("amount_base").eq("id", id).single()).amount_base)).toBe(500);
    expect((await ada.db.rpc("save_expense", expense({ amount: 10, currency: "EUR", shares: [] }))).error?.message).toContain("rate_required");
  });
  it("tracks partial payments and blocks overpayment", async () => {
    const p = ok(await ada.db.from("payments").insert({ trip_id: trip, title: "Otel", amount: 150 }).select().single());
    ok(await ada.db.rpc("save_expense", expense({ payment_id: p.id })));
    expect((await ada.db.rpc("save_expense", expense({ payment_id: p.id }))).error?.message).toContain("overpayment");
    expect((await ada.db.from("payments").update({ amount: 50 }).eq("id", p.id)).error?.message).toContain("overpayment");
  });
  it("keeps personal expenses private", async () => {
    const id = ok(await bora.db.rpc("save_expense", expense({ is_personal: true, paid_by: tr.Bora, shares: [] })));
    expect((await ada.db.from("expenses").select("id").eq("id", id)).data).toEqual([]);
    expect(ok(await bora.db.from("expenses").select("id").eq("id", id)).length).toBe(1);
  });
  it("only the receiver confirms a settlement", async () => {
    const s = { trip_id: trip, from_traveler: tr.Bora, to_traveler: tr.Ada, amount: 50 };
    expect((await bora.db.from("settlements").insert({ ...s, status: "confirmed" })).error).not.toBeNull();
    const row = ok(await bora.db.from("settlements").insert(s).select().single());
    expect((await bora.db.rpc("respond_settlement", { p_id: row.id, p_accept: true })).error?.message).toContain("not_allowed");
    expect((await cem.db.rpc("respond_settlement", { p_id: row.id, p_accept: true })).error?.message).toContain("not_allowed");
    expect((await ada.db.rpc("respond_settlement", { p_id: row.id, p_accept: true })).error).toBeNull();
    expect(ok(await bora.db.from("notifications").select("type").eq("type", "settlement_confirmed")).length).toBe(1);
    // receiver without an account: admin yes, plain member no
    const kid = ok(await ada.db.from("travelers").insert({ group_id: gid, name: "Can", kind: "child" }).select().single());
    const r2 = ok(await bora.db.from("settlements").insert({ ...s, to_traveler: kid.id }).select().single());
    expect((await bora.db.rpc("respond_settlement", { p_id: r2.id, p_accept: true })).error?.message).toContain("not_allowed");
    expect((await ada.db.rpc("respond_settlement", { p_id: r2.id, p_accept: true })).error).toBeNull();
  });
});

describe("polls", () => {
  it("hides voters of anonymous polls, also from admins, and shows live counts", async () => {
    const pid = ok(await ada.db.rpc("create_poll", { p: { group_id: gid, question: "Nereye?", anonymous: true, options: [{ label: "Girne" }, { label: "Kaş" }] } }));
    const o = ok(await ada.db.from("poll_options").select("*").eq("poll_id", pid).order("position"));
    ok(await bora.db.rpc("cast_vote", { p_poll: pid, p_options: [o[1].id] }));
    expect(ok(await ada.db.from("poll_votes").select("*").eq("poll_id", pid))).toEqual([]);
    expect(ok(await ada.db.from("poll_options").select("vote_count").eq("id", o[1].id).single()).vote_count).toBe(1);
    expect((await bora.db.rpc("cast_vote", { p_poll: pid, p_options: [o[0].id, o[1].id] })).error?.message).toContain("single_choice");
    expect((await cem.db.rpc("cast_vote", { p_poll: pid, p_options: [o[0].id] })).error?.message).toContain("not_allowed");
    expect((await ada.db.from("poll_options").update({ vote_count: 99 }).eq("id", o[0].id)).error).not.toBeNull();
    ok(await ada.db.from("polls").update({ closed: true }).eq("id", pid));
    expect((await bora.db.rpc("cast_vote", { p_poll: pid, p_options: [o[0].id] })).error?.message).toContain("poll_closed");
  });
});

describe("documents", () => {
  it("private by default, shareable with chosen people, files follow the row", async () => {
    const id = randomUUID(), path = `${gid}/${id}/pasaport.pdf`;
    ok(await ada.db.from("documents").insert({ id, group_id: gid, trip_id: trip, title: "Pasaport", kind: "passport", path, mime: "application/pdf", size: 4 }));
    expect((await ada.db.storage.from("documents").upload(path, new Blob(["test"], { type: "application/pdf" }))).error).toBeNull();
    const read = async (u: U) => !(await u.db.storage.from("documents").download(path)).error;
    expect(await read(ada)).toBe(true);
    expect(await read(bora)).toBe(false);
    expect((await bora.db.from("documents").select("id").eq("id", id)).data).toEqual([]);
    ok(await ada.db.from("documents").update({ visibility: "selected" }).eq("id", id));
    expect(await read(bora)).toBe(false);
    ok(await ada.db.from("document_shares").insert({ document_id: id, user_id: bora.id }));
    expect(await read(bora)).toBe(true);
    expect((await ada.db.from("document_shares").insert({ document_id: id, user_id: cem.id })).error?.message).toContain("user_not_in_group");
    expect(await read(cem)).toBe(false);
    expect((await bora.db.from("document_shares").insert({ document_id: id, user_id: ada.id })).error).not.toBeNull();
    expect((await bora.db.storage.from("documents").upload(`${gid}/${id}/x.pdf`, new Blob(["x"], { type: "application/pdf" }))).error).not.toBeNull();
    expect((await ada.db.storage.from("documents").remove([path])).error).toBeNull();
    ok(await ada.db.from("documents").delete().eq("id", id));
  });
  it("memories and covers stay inside the group", async () => {
    const png = new Blob(["x"], { type: "image/png" });
    expect((await cem.db.storage.from("memories").upload(`${trip}/a.png`, png)).error).not.toBeNull();
    expect((await bora.db.storage.from("memories").upload(`${trip}/a.png`, png)).error).toBeNull();
    expect((await cem.db.storage.from("memories").download(`${trip}/a.png`)).error).not.toBeNull();
    expect((await cem.db.storage.from("covers").upload(`${gid}/a.png`, png)).error).not.toBeNull();
    await bora.db.storage.from("memories").remove([`${trip}/a.png`]);
  });
});

describe("personal data and reminders", () => {
  it("personal tasks and notes are visible to their owner only", async () => {
    const t = ok(await ada.db.from("tasks").insert({ trip_id: trip, title: "Valiz", scope: "personal" }).select().single());
    expect((await bora.db.from("tasks").select("id").eq("id", t.id)).data).toEqual([]);
    const a = ok(await ada.db.from("activities").insert({ trip_id: trip, day: "2027-07-02", title: "Kale" }).select().single());
    ok(await ada.db.from("activity_notes").insert({ activity_id: a.id, trip_id: trip, body: "gizli" }));
    expect(ok(await bora.db.from("activity_notes").select("*").eq("activity_id", a.id))).toEqual([]);
    expect(ok(await bora.db.from("notifications").select("id").eq("type", "program")).length).toBe(1);
  });
  it("generates each reminder once", async () => {
    const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    ok(await ada.db.from("payments").insert({ trip_id: trip, title: "Kapora", amount: 10, due_on: day, responsible_id: tr.Bora }));
    ok(await admin.rpc("generate_reminders"));
    ok(await admin.rpc("generate_reminders"));
    const n = ok(await bora.db.from("notifications").select("*").in("type", ["payment_due"]));
    expect(n.length).toBe(1);
    expect(ok(await ada.db.from("notifications").select("id").in("type", ["payment_due"])).length).toBe(0);
  });
  it("a suspended account loses access", async () => {
    await admin.from("profiles").update({ is_suspended: true }).eq("id", bora.id);
    expect((await bora.db.from("trips").select("id")).data).toEqual([]);
    await admin.from("profiles").update({ is_suspended: false }).eq("id", bora.id);
  });
});
