"use client";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { explain, invalidate } from "./data";
import { sb } from "./supabase/client";

/** Expenses saved while offline. They wait in this browser and are sent to the server as soon as the connection returns. */
export interface Pending { key: string; trip_id: string; title: string; amount: number; currency: string; at: string; p: Record<string, unknown> }
const K = "tc:outbox", subs = new Set<() => void>();
let snap: Pending[] | null = null;
const read = (): Pending[] => { if (snap) return snap; try { snap = JSON.parse(localStorage.getItem(K) ?? "[]") as Pending[]; } catch { snap = []; } return snap; };
const write = (l: Pending[]) => { snap = l; try { localStorage.setItem(K, JSON.stringify(l)); } catch { /* storage full */ } subs.forEach((f) => f()); };
const EMPTY: Pending[] = [];
export const isNetworkError = (m: string) => !navigator.onLine || /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(m);

export function queueExpense(p: Record<string, unknown>) {
  write([...read(), { key: crypto.randomUUID(), trip_id: String(p.trip_id), title: String(p.title), amount: Number(p.amount), currency: String(p.currency), at: new Date().toISOString(), p }]);
}
export function usePending(tripId?: string) {
  const all = useSyncExternalStore((f) => { subs.add(f); const s = (e: StorageEvent) => { if (e.key === K) { snap = null; f(); } }; addEventListener("storage", s); return () => { subs.delete(f); removeEventListener("storage", s); }; }, read, () => EMPTY);
  return tripId ? all.filter((x) => x.trip_id === tripId) : all;
}
let running = false;
/** Sends what is waiting, oldest first. Stops at the first network failure; a rejected expense is dropped with a message so it cannot block the rest. */
export async function flushOutbox() {
  if (running || !navigator.onLine || !read().length) return;
  running = true;
  let sent = 0;
  try {
    for (const x of [...read()]) {
      const { error } = await sb().rpc("save_expense", { p: x.p });
      if (error && isNetworkError(error.message)) break;
      write(read().filter((y) => y.key !== x.key));
      if (error) toast.error(`${x.title}: ${explain(error.message)}`); else sent++;
    }
  } finally { running = false; }
  if (sent) { await invalidate("expenses", "expense_shares"); toast.success(sent === 1 ? "Çevrimdışı eklenen harcama kaydedildi" : `Çevrimdışı eklenen ${sent} harcama kaydedildi`); }
}
