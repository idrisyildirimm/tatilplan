"use client";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { sb } from "./supabase/client";
import type { Locale } from "./i18n";

/*
 * Small live query layer: every mounted query refetches when one of its tables changes (Supabase Realtime, filtered
 * by RLS) and keeps its last result in localStorage so the programme stays readable without a connection.
 */
interface Entry { data: unknown; error: string | null; at: number; subs: Set<() => void>; tables: string[]; run: () => Promise<void>; busy?: Promise<void>; again?: boolean }
const store = new Map<string, Entry>();
const channels = new Map<string, { ch: RealtimeChannel; n: number }>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const PREFIX = "tc:q:";

const emit = (e: Entry) => e.subs.forEach((f) => f());
export function invalidate(...tables: string[]) {
  return Promise.all([...store.values()].filter((e) => e.subs.size && e.tables.some((t) => tables.includes(t))).map((e) => e.run()));
}
function watch(table: string) {
  const c = channels.get(table);
  if (c) { c.n++; return; }
  const ch = sb().channel(`t:${table}`).on("postgres_changes", { event: "*", schema: "public", table }, () => {
    clearTimeout(timers.get(table));
    timers.set(table, setTimeout(() => void invalidate(table), 120));
  }).subscribe();
  channels.set(table, { ch, n: 1 });
}
function unwatch(table: string) {
  const c = channels.get(table);
  if (c && --c.n <= 0) { channels.delete(table); void sb().removeChannel(c.ch); }
}
/** Wipe everything kept on the device. Called on sign-out. */
export async function clearLocalData() {
  store.clear();
  Object.keys(localStorage).filter((k) => k.startsWith("tc:")).forEach((k) => localStorage.removeItem(k));
  if ("caches" in window) for (const k of await caches.keys()) if (k.startsWith("tc-private")) await caches.delete(k);
}

type Result<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;
export function useLive<T>(key: string | null, fetcher: () => Result<T>, tables: string[]) {
  const k = key ?? "";
  const tableKey = tables.join(",");
  const ensure = () => {
    let e = store.get(k);
    if (!e) {
      let saved: unknown;
      try { const s = localStorage.getItem(PREFIX + k); if (s) saved = JSON.parse(s); } catch { /* ignore */ }
      const entry: Entry = { data: saved, error: null, at: 0, subs: new Set(), tables, run: async () => {
        if (entry.busy) { entry.again = true; return entry.busy; }
        entry.busy = (async () => {
          do {
            entry.again = false;
            const { data, error } = await Promise.resolve(fetcher()).catch((x: Error) => ({ data: null, error: { message: x.message } }));
            if (error) entry.error = error.message;
            else {
              entry.error = null; entry.at = Date.now();
              if (JSON.stringify(data) !== JSON.stringify(entry.data) || entry.data === undefined) entry.data = data;
              if (store.get(k) === entry) try { localStorage.setItem(PREFIX + k, JSON.stringify(data)); } catch { /* storage full */ }
            }
          } while (entry.again);
        })();
        await entry.busy; entry.busy = undefined; emit(entry); version(entry);
      } };
      store.set(k, e = entry);
    }
    return e;
  };
  const subscribe = useCallback((f: () => void) => {
    if (!k) return () => {};
    const e = ensure();
    e.subs.add(f); e.tables.forEach(watch);
    if (!e.busy && Date.now() - e.at > 3000) void e.run(); // a fetch already in flight serves this subscriber too
    return () => { e.subs.delete(f); e.tables.forEach(unwatch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k, tableKey]);
  const snap = useSyncExternalStore(subscribe, () => (k ? snapshot(ensure()) : EMPTY), () => EMPTY);
  return { data: snap.data as T | undefined, error: snap.error, loading: !!k && snap.data === undefined && !snap.error };
}
interface Snap { data: unknown; error: string | null }
const EMPTY: Snap = { data: undefined, error: null };
const snaps = new WeakMap<Entry, Snap>();
function version(e: Entry) { snaps.delete(e); emit(e); }
function snapshot(e: Entry): Snap {
  const s = snaps.get(e);
  if (s && s.data === e.data && s.error === e.error) return s;
  const n = { data: e.data, error: e.error };
  snaps.set(e, n);
  return n;
}

interface TableOpts { select?: string; order?: string; desc?: boolean; limit?: number; also?: string[]; skip?: boolean }
export function useTable<T>(table: string, match: Record<string, string | null | undefined>, o: TableOpts = {}) {
  const ready = !o.skip && Object.values(match).every((v) => v !== undefined);
  const key = ready ? `${table}?${JSON.stringify(match)}${o.select ?? ""}${o.order ?? ""}${o.limit ?? ""}` : null;
  const r = useLive<T[]>(key, () => {
    let q = sb().from(table).select(o.select ?? "*");
    for (const [c, v] of Object.entries(match)) q = v === null ? q.is(c, null) : q.eq(c, v as string);
    if (o.order) q = q.order(o.order, { ascending: !o.desc });
    if (o.limit) q = q.limit(o.limit);
    return q as unknown as Result<T[]>;
  }, [table, ...(o.also ?? [])]);
  const rows = useMemo(() => r.data ?? [], [r.data]);
  return { ...r, rows };
}

const messages: Record<string, [string, string]> = {
  last_admin: ["Grupta en az bir yönetici kalmalı. Önce başka birini yönetici yap.", "A group needs at least one admin. Make someone else admin first."],
  invite_invalid: ["Bu davet geçersiz ya da süresi dolmuş. Yöneticiden yeni bağlantı iste.", "This invite is invalid or expired. Ask an admin for a new link."],
  shares_mismatch: ["Paylaşılan tutarların toplamı harcamaya eşit olmalı.", "The shares must add up to the expense."],
  overpayment: ["Ödenen tutar, ödemenin toplamını aşıyor.", "This would exceed the total of the payment."],
  payment_currency_mismatch: ["Para birimi, bağlı ödemeyle aynı olmalı.", "The currency must match the linked payment."],
  currency_locked: ["Harcama girildikten sonra tatilin para birimi değiştirilemez.", "The trip currency cannot change once expenses exist."],
  rate_required: ["Bu para birimi için kur gir.", "Enter an exchange rate for this currency."],
  poll_closed: ["Bu oylama kapandı.", "This poll is closed."],
  plan_limit_reached: ["Grubun paket sınırına ulaşıldı.", "The group has reached its plan limit."],
  not_allowed: ["Bunu yapmak için yetkin yok.", "You do not have permission to do this."],
  already_answered: ["Bu kayıt zaten yanıtlanmış.", "This record has already been answered."],
  signups_disabled: ["Yeni kayıtlar şu anda kapalı.", "New sign-ups are currently closed."],
  "row-level security": ["Bunu yapmak için yetkin yok.", "You do not have permission to do this."],
  "permission denied": ["Bunu yapmak için yetkin yok.", "You do not have permission to do this."],
  "still referenced": ["Bu kayıt harcamalarda kullanılıyor. Önce ilgili harcamaları düzenle.", "This is used in expenses. Change those expenses first."],
  "violates foreign key": ["Bu kayıt başka kayıtlarda kullanılıyor.", "This is used by other records."],
  "duplicate key": ["Bu kayıt zaten var.", "This already exists."],
  "violates check": ["Girilen değerlerden biri geçersiz. Tarihleri ve tutarları kontrol et.", "One of the values is not valid. Check dates and amounts."],
  "Failed to fetch": ["Bağlantı yok. İnternete bağlanınca tekrar dene.", "No connection. Try again when you are online."],
  "Invalid login credentials": ["E-posta ya da şifre hatalı.", "Wrong email or password."],
  "already registered": ["Bu e-posta ile bir hesap var. Giriş yapmayı dene.", "An account with this email exists. Try signing in."],
  "Email not confirmed": ["E-postana gelen bağlantıyla hesabını doğrula.", "Confirm your account with the link we emailed you."],
  "exceeded the maximum": ["Dosya çok büyük.", "The file is too large."],
  "mime type": ["Bu dosya türü desteklenmiyor.", "This file type is not supported."],
  ai_not_configured: ["Yapay zekâ anahtarı tanımlı değil. Yönetici, Admin > API ayarları bölümünden ekleyebilir.", "No AI key is set. An admin can add one under Admin > API settings."],
  ai_no_credit: ["Yapay zekâ hesabında kredi kalmadı. Yönetici OpenAI hesabına kredi yüklediğinde asistan çalışır.", "The AI account has no credit left. The assistant works again once the admin adds credit."],
  ai_limit: ["Günlük yapay zekâ sınırına ulaşıldı. Yarın tekrar dene.", "Daily AI limit reached. Try again tomorrow."],
  ai_refused: ["Asistan bu isteği yanıtlayamadı. Farklı bir şekilde sor.", "The assistant could not answer this. Try asking differently."],
  ai_failed: ["Asistana ulaşılamadı. Biraz sonra tekrar dene.", "The assistant is unavailable. Try again shortly."],
  source_unavailable: ["Veri kaynağı şu anda yanıt vermiyor. Biraz sonra dene ya da bilgiyi elle ekle.", "The data source is not responding. Try again shortly or add it manually."],
};
const currentLocale = (): Locale => (typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "tr");
export function explain(msg: string) {
  const i = currentLocale() === "tr" ? 0 : 1;
  const hit = Object.entries(messages).find(([k]) => msg.includes(k));
  return hit ? hit[1][i] : [`İşlem tamamlanamadı: ${msg}`, `That did not work: ${msg}`][i];
}
/** Runs a mutation, shows the outcome and refreshes the affected tables. Returns false when it failed. */
export async function act(p: PromiseLike<{ error: { message: string } | null }>, tables: string[] = [], ok?: string) {
  const { error } = await Promise.resolve(p).catch((e: Error) => ({ error: { message: e.message } }));
  if (error) { toast.error(explain(error.message)); return false; }
  if (ok) toast.success(ok);
  if (tables.length) await invalidate(...tables);
  return true;
}
export async function api<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j as T;
}
/** Remote read-only data (weather, rates) with a short memory cache. */
export function useApi<T>(url: string | null) {
  const [s, set] = useState<{ url: string | null; data?: T; error?: string }>({ url: null });
  useEffect(() => {
    if (!url) return;
    let live = true;
    let p = memo.get(url);
    if (!p) { p = api(url); memo.set(url, p); p.catch(() => memo.delete(url)); setTimeout(() => memo.delete(url), 600_000); }
    p.then((d) => live && set({ url, data: d as T }), (e: Error) => live && set({ url, error: e.message }));
    return () => { live = false; };
  }, [url]);
  return s.url === url ? { data: s.data, error: s.error, loading: false } : { data: undefined, error: undefined, loading: !!url };
}
const memo = new Map<string, Promise<unknown>>();
/** Delete a trip or group together with its files. */
export const purge = (kind: "trip" | "group", id: string) => api("/api/purge", { kind, id }).then(() => ({ error: null }), (e: Error) => ({ error: { message: e.message } }));
