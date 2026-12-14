// Who paid what, and who still has to pay what, per person or per couple / family. Pure, so it can be tested.
import { toCents, type Transfer } from "./money";

export interface BoardUnit { id: string; members: string[] }
export interface PaidLine { id: string; kind: "expense" | "settlement"; title: string; by: string; to?: string; date: string; cents: number }
/** `cents` is null when no exchange rate is available, so a wrong total is never shown. */
export interface DueLine { id: string; kind: "bill" | "debt"; title: string; by?: string; to?: string; date: string | null; cents: number | null; left?: number; currency?: string; state: "partial" | "pending" | "overdue"; waiting: number }
export interface BoardRow { id: string; members: string[]; paid: PaidLine[]; due: DueLine[]; owed: { id: string; from: string; cents: number; waiting: number }[]; paidCents: number; dueCents: number | null; owedCents: number; overdue: boolean }
export interface BoardBill { id: string; title: string; left: number; currency: string; due_on: string | null; responsible_id: string | null; state: string }

const sum = (l: { cents: number }[]) => l.reduce((s, x) => s + x.cents, 0);
export function buildBoard(i: {
  units: BoardUnit[]; bills: BoardBill[]; transfers: Transfer[];
  expenses: { id: string; title: string; paid_by: string | null; amount_base: number; spent_on: string; is_personal: boolean }[];
  settlements: { id: string; from_traveler: string; to_traveler: string; amount: number; paid_on: string; status: string }[];
  toTrip: (amount: number, currency: string) => number | undefined;
}): { rows: BoardRow[]; unassigned: DueLine[] } {
  const bill = (b: BoardBill): DueLine => { const v = i.toTrip(b.left, b.currency); return { id: b.id, kind: "bill", title: b.title, by: b.responsible_id ?? undefined, date: b.due_on, cents: v === undefined ? null : toCents(v), left: b.left, currency: b.currency, state: b.state as DueLine["state"], waiting: 0 }; };
  const open = i.bills.filter((b) => b.left > 0), unitOf = new Map(i.units.flatMap((u) => u.members.map((m) => [m, u.id] as const)));
  const waiting = (from: string, to: string) => i.settlements.filter((s) => s.status === "pending" && unitOf.get(s.from_traveler) === from && unitOf.get(s.to_traveler) === to).reduce((n, s) => n + toCents(s.amount), 0);
  const rows = i.units.map((u): BoardRow => {
    const has = (id: string | null) => !!id && u.members.includes(id);
    const paid: PaidLine[] = [
      ...i.expenses.filter((e) => !e.is_personal && has(e.paid_by)).map((e) => ({ id: e.id, kind: "expense" as const, title: e.title, by: e.paid_by!, date: e.spent_on, cents: toCents(e.amount_base) })),
      // money moved inside one couple or family is not a payment to the group
      ...i.settlements.filter((s) => s.status === "confirmed" && has(s.from_traveler) && !has(s.to_traveler)).map((s) => ({ id: s.id, kind: "settlement" as const, title: "", by: s.from_traveler, to: s.to_traveler, date: s.paid_on, cents: toCents(s.amount) })),
    ].sort((a, b) => b.date.localeCompare(a.date));
    const due: DueLine[] = [
      ...open.filter((b) => has(b.responsible_id)).map(bill).sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9")),
      ...i.transfers.filter((x) => x.from === u.id).map((x): DueLine => ({ id: `${x.from}-${x.to}`, kind: "debt", title: "", to: x.to, date: null, cents: toCents(x.amount), state: "pending", waiting: waiting(x.from, x.to) })),
    ];
    const owed = i.transfers.filter((x) => x.to === u.id).map((x) => ({ id: `${x.from}-${x.to}`, from: x.from, cents: toCents(x.amount), waiting: waiting(x.from, x.to) }));
    return { id: u.id, members: u.members, paid, due, owed, paidCents: sum(paid), dueCents: due.some((d) => d.cents === null) ? null : due.reduce((s, d) => s + d.cents!, 0), owedCents: sum(owed), overdue: due.some((d) => d.state === "overdue") };
  });
  return { rows, unassigned: open.filter((b) => !b.responsible_id || !unitOf.has(b.responsible_id)).map(bill) };
}
