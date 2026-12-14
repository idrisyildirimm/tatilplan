import { describe, expect, it } from "vitest";
import { buildBoard } from "@/lib/board";
import { balancesByParty, computeBalances, minimalTransfers, splitByParty, splitByWeight, splitEqual, toCents } from "@/lib/money";
import { findConflicts, msUntil, phase, suggestDates } from "@/lib/dates";

const sum = (s: { amount: number }[]) => s.reduce((a, b) => a + toCents(b.amount), 0);

describe("splitting", () => {
  it("never loses a cent", () => {
    expect(splitEqual(100, ["a", "b", "c"]).map((s) => s.amount)).toEqual([33.34, 33.33, 33.33]);
    for (let n = 1; n < 12; n++) for (const amt of [0.01, 0.05, 1, 99.99, 1234.56, 100000.01])
      expect(sum(splitEqual(amt, Array.from({ length: n }, (_, i) => String(i))))).toBe(toCents(amt));
  });
  it("weights", () => {
    expect(splitByWeight(90, [{ id: "a", weight: 2 }, { id: "b", weight: 1 }]).map((s) => s.amount)).toEqual([60, 30]);
    expect(splitByWeight(90, [{ id: "a", weight: 0 }])).toEqual([]);
  });
  it("by couple / family: one equal part per unit", () => {
    const t = [{ id: "a", name: "", party_id: "p" }, { id: "b", name: "", party_id: "p" }, { id: "c", name: "", party_id: null }];
    expect(splitByParty(100, t)).toEqual([{ traveler_id: "a", amount: 25 }, { traveler_id: "b", amount: 25 }, { traveler_id: "c", amount: 50 }]);
  });
});

describe("balances and settlement", () => {
  const ex = [{ id: "1", paid_by: "a", amount_base: 90, is_personal: false }, { id: "2", paid_by: "b", amount_base: 30, is_personal: false }, { id: "3", paid_by: "c", amount_base: 500, is_personal: true }];
  const sh = ["1", "2"].flatMap((e) => ["a", "b", "c"].map((t) => ({ expense_id: e, traveler_id: t, amount_base: e === "1" ? 30 : 10 })));
  it("ignores personal expenses and unconfirmed settlements", () => {
    const b = computeBalances(ex, sh, [{ from_traveler: "c", to_traveler: "a", amount: 40, status: "pending" }]);
    expect(Object.fromEntries(b)).toEqual({ a: 5000, b: -1000, c: -4000 });
    const after = computeBalances(ex, sh, [{ from_traveler: "c", to_traveler: "a", amount: 40, status: "confirmed" }]);
    expect(Object.fromEntries(after)).toEqual({ a: 1000, b: -1000, c: 0 });
  });
  it("merges couples", () => {
    const b = balancesByParty(new Map([["a", 5000], ["b", -1000], ["c", -4000]]), [{ id: "a", name: "", party_id: "p" }, { id: "b", name: "", party_id: "p" }, { id: "c", name: "", party_id: null }]);
    expect(Object.fromEntries(b)).toEqual({ p: 4000, c: -4000 });
  });
  it("finds the true minimum where greedy does not", () => {
    // two independent zero-sum groups: {7,-3,-4} and {6,-5,-1}; a naive largest-first match needs 5
    const t = minimalTransfers(new Map([["a", 700], ["b", -300], ["c", -400], ["d", 600], ["e", -500], ["f", -100]]));
    expect(t.length).toBe(4);
  });
  it("always clears every balance", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 60; k++) {
      const n = 2 + Math.floor(rnd() * 17);
      const v = Array.from({ length: n - 1 }, () => Math.floor(rnd() * 20000) - 10000);
      v.push(-v.reduce((a, b) => a + b, 0));
      const b = new Map(v.map((c, i) => [String(i), c]));
      const t = minimalTransfers(b);
      for (const x of t) { expect(x.amount).toBeGreaterThan(0); b.set(x.from, b.get(x.from)! + toCents(x.amount)); b.set(x.to, b.get(x.to)! - toCents(x.amount)); }
      expect([...b.values()].every((c) => c === 0)).toBe(true);
      expect(t.length).toBeLessThan(n);
    }
  });
});

describe("who paid, who still pays", () => {
  const base = {
    expenses: [{ id: "e1", title: "Otel", paid_by: "a", amount_base: 900, spent_on: "2026-01-01", is_personal: false }, { id: "e2", title: "Hediye", paid_by: "a", amount_base: 50, spent_on: "2026-01-02", is_personal: true }],
    bills: [{ id: "p1", title: "Kalan", left: 100, currency: "EUR", due_on: "2026-02-01", responsible_id: "b", state: "partial" }, { id: "p2", title: "Transfer", left: 40, currency: "TRY", due_on: null, responsible_id: null, state: "pending" }, { id: "p3", title: "Bitti", left: 0, currency: "TRY", due_on: null, responsible_id: "b", state: "paid" }],
    settlements: [{ id: "s1", from_traveler: "c", to_traveler: "a", amount: 120.5, paid_on: "2026-01-03", status: "confirmed" }, { id: "s2", from_traveler: "b", to_traveler: "a", amount: 30, paid_on: "2026-01-03", status: "pending" }, { id: "s3", from_traveler: "c", to_traveler: "a", amount: 5, paid_on: "2026-01-03", status: "rejected" }],
    toTrip: (n: number, c: string) => (c === "TRY" ? n : n * 50),
  };
  const solo = ["a", "b", "c"].map((id) => ({ id, members: [id] }));
  it("lists payments, bills and debts under the right person", () => {
    const { rows: [a, b, c], unassigned } = buildBoard({ ...base, units: solo, transfers: [{ from: "b", to: "a", amount: 300 }, { from: "c", to: "a", amount: 179.5 }] });
    expect([a.paidCents, a.dueCents, a.owedCents]).toEqual([90000, 0, 47950]); // personal expenses never show
    expect([b.paidCents, b.dueCents]).toEqual([0, 500000 + 30000]); expect(b.due.map((d) => d.kind)).toEqual(["bill", "debt"]); expect(b.due[1].waiting).toBe(3000);
    expect([c.paidCents, c.dueCents]).toEqual([12050, 17950]); expect(unassigned.map((x) => x.title)).toEqual(["Transfer"]);
  });
  it("keeps transfers inside a family out, and gives no total without a rate", () => {
    const { rows } = buildBoard({ ...base, toTrip: (n, c) => (c === "TRY" ? n : undefined), units: [{ id: "f", members: ["a", "c"] }, { id: "b", members: ["b"] }], transfers: [{ from: "b", to: "f", amount: 300 }] });
    expect(rows[0].paidCents).toBe(90000); expect(rows[0].owed[0].waiting).toBe(3000); expect(rows[1].dueCents).toBeNull();
  });
});
describe("programme conflicts", () => {
  const s = (id: string, a: string, b: string | null, extra = {}) => ({ id, day: "2027-07-01", start_time: a, end_time: b, ...extra });
  it("detects overlap but not touching slots", () => {
    expect(findConflicts([s("a", "10:00", "12:00"), s("b", "12:00", "13:00")]).size).toBe(0);
    expect(findConflicts([s("a", "10:00", "12:00"), s("b", "11:30", "13:00")]).get("a")).toEqual(["b"]);
  });
  it("counts travel time, midnight and separate groups", () => {
    expect(findConflicts([s("a", "10:00", "12:00"), s("b", "12:00", "13:00", { travel_minutes: 20 })]).size).toBe(2);
    expect(findConflicts([s("a", "23:00", "02:00"), { id: "b", day: "2027-07-02", start_time: "01:00", end_time: "03:00" }]).size).toBe(2);
    expect(findConflicts([s("a", "10:00", "12:00", { travelers: ["x"] }), s("b", "11:00", "13:00", { travelers: ["y"] })]).size).toBe(0);
  });
});

describe("dates", () => {
  it("prefers windows where nobody is blocked", () => {
    const rows = [
      ...["2027-07-01", "2027-07-02", "2027-07-03"].map((day) => ({ user_id: "a", day, status: "yes" as const })),
      ...["2027-07-02", "2027-07-03"].map((day) => ({ user_id: "b", day, status: "yes" as const })),
      { user_id: "b", day: "2027-07-01", status: "no" as const },
    ];
    const r = suggestDates(["a", "b"], rows, "2027-07-01", "2027-07-10", 2);
    expect(r[0]).toMatchObject({ start: "2027-07-02", end: "2027-07-03", score: 100, free: 2, blocked: [] });
  });
  it("uses the destination clock for phase and countdown", () => {
    const at = new Date("2027-06-30T22:30:00Z"); // 1 July 01:30 in Istanbul
    const t = { start_date: "2027-07-01", end_date: "2027-07-05", timezone: "Europe/Istanbul", status: "confirmed" };
    expect(phase(t, at)).toBe("active");
    expect(phase({ ...t, timezone: "Europe/London" }, at)).toBe("upcoming");
    expect(msUntil("2027-07-01", "02:30", "Europe/Istanbul", at)).toBe(3600000);
  });
});
