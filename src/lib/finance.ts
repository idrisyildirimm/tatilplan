"use client";
import { useMemo } from "react";
import { useApi, useTable } from "./data";
import { zonedNow } from "./dates";
import { balancesByParty, computeBalances, minimalTransfers, round2, toCents, type Currency } from "./money";
import { useTrip } from "./trip";
import type { Expense, ExpenseShare, Payment, Settlement, TripBudget } from "./types";

/** Today's reference rate from one currency to another, or undefined when the source is unreachable. */
export function useRates() {
  const { data } = useApi<{ date: string; rates: Record<string, number> }>("/api/rates");
  return { date: data?.date, rate: (from: Currency | string, to: Currency | string) => (from === to ? 1 : data?.rates[from] && data.rates[to] ? data.rates[to] / data.rates[from] : undefined) };
}
export type PaymentState = Payment & { paid: number; left: number; state: "paid" | "partial" | "pending" | "overdue"; entries: Expense[] };

export function useFinance() {
  const { trip, people, travelers, parties } = useTrip(), { rate } = useRates();
  const m = { trip_id: trip.id };
  const ex = useTable<Expense>("expenses", m, { order: "spent_on", desc: true }), { rows: shares } = useTable<ExpenseShare>("expense_shares", m);
  const { rows: payments } = useTable<Payment>("payments", m, { order: "due_on" }), { rows: settlements } = useTable<Settlement>("settlements", m, { order: "created_at", desc: true }), { rows: budgets } = useTable<TripBudget>("trip_budgets", m);
  const today = zonedNow(trip.timezone).day;
  const eur = rate("EUR", trip.currency);
  return useMemo(() => {
    const common = ex.rows.filter((e) => !e.is_personal), spent = round2(common.reduce((s, e) => s + Number(e.amount_base), 0));
    const states: PaymentState[] = payments.map((p) => {
      const entries = common.filter((e) => e.payment_id === p.id), paid = round2(entries.reduce((s, e) => s + Number(e.amount), 0)), left = round2(Number(p.amount) - paid);
      return { ...p, paid, left, entries, state: left <= 0 ? "paid" : p.due_on && p.due_on < today ? "overdue" : paid > 0 ? "partial" : "pending" };
    });
    // unpaid commitments in the trip currency; null when a needed rate is missing, so a wrong total is never shown
    const open = states.filter((p) => p.left > 0);
    const pending = open.every((p) => rate(p.currency, trip.currency)) ? round2(open.reduce((s, p) => s + p.left * rate(p.currency, trip.currency)!, 0)) : null;
    const bal = computeBalances(common.map((e) => ({ ...e, amount_base: Number(e.amount_base) })), shares.map((s) => ({ ...s, amount_base: Number(s.amount_base) })), settlements.map((s) => ({ ...s, amount: Number(s.amount) })));
    const unit = balancesByParty(bal, travelers);
    const perPerson = new Map<string, { share: number; paid: number }>();
    for (const t of travelers) perPerson.set(t.id, { share: 0, paid: 0 });
    for (const s of shares) { const p = perPerson.get(s.traveler_id); if (p) p.share += toCents(s.amount_base); }
    for (const e of common) { const p = e.paid_by ? perPerson.get(e.paid_by) : undefined; if (p) p.paid += toCents(e.amount_base); }
    const byCat: Record<string, number> = {};
    for (const e of common) byCat[e.category] = round2((byCat[e.category] ?? 0) + Number(e.amount_base));
    const unitName = (id: string) => parties.find((p) => p.id === id)?.name ?? travelers.find((t) => t.id === id)?.name ?? "?";
    return {
      loading: ex.loading, error: ex.error, expenses: ex.rows, common, personal: ex.rows.filter((e) => e.is_personal), shares, payments: states, settlements, budgets, spent, pending, perPerson, byCat, balances: bal, unitBalances: unit, unitName,
      transfers: minimalTransfers(bal), unitTransfers: minimalTransfers(unit), perHead: people.length ? round2(spent / people.length) : 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex.rows, ex.loading, ex.error, shares, payments, settlements, budgets, travelers, parties, people.length, today, trip.currency, eur]);
}
export type Finance = ReturnType<typeof useFinance>;
