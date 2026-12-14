import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, requirePlatformAdmin } from "@/lib/supabase/server";
import { SECRET_KEYS } from "@/lib/secrets";
import { dispatchNotifications } from "@/lib/channels";

/** Platform overview. Admins see who uses the platform, never the contents of trips, finances, chats or documents. */
export async function GET() {
  const auth = await requirePlatformAdmin();
  if ("error" in auth) return auth.error;
  const db = auth.admin;
  const n = async (t: string, f?: (q: any) => any) => { const q = db.from(t).select("*", { count: "exact", head: true }); return (await (f ? f(q) : q)).count ?? 0; }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const week = new Date(Date.now() - 7 * 86400_000).toISOString(), today = new Date().toISOString().slice(0, 10);
  const [users, profiles, groups, trips, settings, secrets, plans, audit, failures, stats] = await Promise.all([
    db.auth.admin.listUsers({ perPage: 1000 }), db.from("profiles").select("id,full_name,avatar_url,is_platform_admin,is_suspended,created_at").order("created_at", { ascending: false }).limit(1000),
    db.from("groups").select("id,name,plan_id,created_at,group_members(count),trips(count)").order("created_at", { ascending: false }).limit(500),
    db.from("trips").select("id,name,start_date,end_date,status,created_at,groups(name)").order("start_date", { ascending: false }).limit(500),
    db.from("app_settings").select("*"), db.from("app_secrets").select("key,updated_at"), db.from("plans").select("*").order("id"), db.from("audit_log").select("*").order("id", { ascending: false }).limit(50),
    db.from("notification_deliveries").select("channel,error,created_at").eq("status", "failed").order("id", { ascending: false }).limit(20),
    Promise.all([n("profiles"), n("profiles", (q) => q.gte("created_at", week)), n("groups"), n("trips"), n("trips", (q) => q.lte("start_date", today).gte("end_date", today)), n("notification_deliveries", (q) => q.eq("status", "sent")), n("ai_suggestions"), n("documents")]),
  ]);
  const mail = new Map(users.data.users.map((u) => [u.id, { email: u.email, last: u.last_sign_in_at }]));
  const [u, newUsers, g, t, active, sent, ai, docs] = stats;
  return NextResponse.json({
    stats: { users: u, newUsers, groups: g, trips: t, active, sent, ai, docs }, users: (profiles.data ?? []).map((p) => ({ ...p, ...mail.get(p.id) })), groups: groups.data, trips: trips.data,
    settings: Object.fromEntries((settings.data ?? []).map((s) => [s.key, s.value])), plans: plans.data, audit: audit.data, failures: failures.data,
    secrets: SECRET_KEYS.map((key) => ({ key, source: process.env[key] ? "env" : secrets.data?.some((s) => s.key === key) ? "db" : null })),
  });
}

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("suspend"), id: z.uuid(), value: z.boolean() }),
  z.object({ action: z.literal("admin"), id: z.uuid(), value: z.boolean() }),
  z.object({ action: z.literal("plan"), id: z.uuid(), value: z.string().max(40) }),
  z.object({ action: z.literal("delete_group"), id: z.uuid() }),
  z.object({ action: z.literal("delete_trip"), id: z.uuid() }),
  z.object({ action: z.literal("setting"), key: z.enum(["signups_enabled", "ai_enabled", "ai_model", "email_enabled", "push_enabled", "whatsapp_enabled", "maintenance_message"]), value: z.union([z.boolean(), z.string().max(300)]) }),
  z.object({ action: z.literal("secret"), key: z.enum(SECRET_KEYS), value: z.string().max(2000) }),
  z.object({ action: z.literal("plan_limits"), id: z.string().max(40), max_trips: z.number().int().positive().nullable(), max_members: z.number().int().positive().nullable(), ai_daily_limit: z.number().int().min(0).max(10000) }),
  z.object({ action: z.literal("broadcast"), title: z.string().trim().min(1).max(160), body: z.string().max(1000) }),
  z.object({ action: z.literal("run_reminders") }),
]);
export async function POST(req: NextRequest) {
  const auth = await requirePlatformAdmin();
  if ("error" in auth) return auth.error;
  const p = Action.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("bad_request");
  const a = p.data, db = auth.admin;
  let error: { message: string } | null = null, result: unknown = null;
  switch (a.action) {
    case "suspend": case "admin":
      if (a.id === auth.user.id) return fail("not_allowed", 409); // no locking yourself out
      ({ error } = await db.from("profiles").update(a.action === "admin" ? { is_platform_admin: a.value } : { is_suspended: a.value }).eq("id", a.id)); break;
    case "plan": ({ error } = await db.from("groups").update({ plan_id: a.value }).eq("id", a.id)); break;
    case "delete_group": {
      const { data: d } = await db.from("documents").select("path").eq("group_id", a.id);
      const { data: m } = await db.from("memories").select("path,trips!inner(group_id)").eq("trips.group_id", a.id);
      ({ error } = await db.from("groups").delete().eq("id", a.id));
      if (!error) { if (d?.length) await db.storage.from("documents").remove(d.map((x) => x.path)); if (m?.length) await db.storage.from("memories").remove(m.map((x) => x.path)); }
      break;
    }
    case "delete_trip": {
      const { data: d } = await db.from("documents").select("path").eq("trip_id", a.id);
      const { data: m } = await db.from("memories").select("path").eq("trip_id", a.id);
      ({ error } = await db.from("trips").delete().eq("id", a.id));
      if (!error) { if (d?.length) await db.storage.from("documents").remove(d.map((x) => x.path)); if (m?.length) await db.storage.from("memories").remove(m.map((x) => x.path)); }
      break;
    }
    case "setting": ({ error } = await db.from("app_settings").upsert({ key: a.key, value: a.value, updated_at: new Date().toISOString() })); break;
    case "secret": ({ error } = a.value.trim() ? await db.from("app_secrets").upsert({ key: a.key, value: a.value.trim(), updated_at: new Date().toISOString() }) : await db.from("app_secrets").delete().eq("key", a.key)); break;
    case "plan_limits": ({ error } = await db.from("plans").update({ max_trips: a.max_trips, max_members: a.max_members, ai_daily_limit: a.ai_daily_limit }).eq("id", a.id)); break;
    case "broadcast": {
      const { data: all } = await db.from("profiles").select("id").eq("is_suspended", false);
      ({ error } = await db.from("notifications").insert((all ?? []).map((u) => ({ user_id: u.id, type: "broadcast", data: { title: a.title, body: a.body }, link: "/app/notifications" }))));
      if (!error) result = await dispatchNotifications();
      break;
    }
    case "run_reminders": { const r = await db.rpc("generate_reminders"); error = r.error; if (!error) result = { reminders: r.data, ...(await dispatchNotifications()) }; break; }
  }
  if (error) return fail(error.message, 400);
  await db.from("audit_log").insert({ actor: auth.user.id, action: a.action, target: "id" in a ? a.id : "key" in a ? a.key : null, detail: a.action === "secret" ? null : a });
  return NextResponse.json({ ok: true, result });
}
