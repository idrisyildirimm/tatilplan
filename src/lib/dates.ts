import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { enGB, tr } from "date-fns/locale";

export const iso = (d: Date) => format(d, "yyyy-MM-dd");
export const loc = (l: string) => (l === "tr" ? tr : enGB);
export const fmt = (d: string | Date, f: string, l = "tr") => format(typeof d === "string" ? parseISO(d) : d, f, { locale: loc(l) });
export const days = (start: string, end: string) => Array.from({ length: differenceInCalendarDays(parseISO(end), parseISO(start)) + 1 }, (_, i) => iso(addDays(parseISO(start), i)));
export const nights = (a?: string | null, b?: string | null) => (a && b ? Math.max(0, differenceInCalendarDays(parseISO(b), parseISO(a))) : 0);
export const hm = (t?: string | null) => (t ? t.slice(0, 5) : "");
export const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMins = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function fmtRange(a: string, b: string, l = "tr") {
  if (a === b) return fmt(a, "d MMMM yyyy", l);
  const same = a.slice(0, 7) === b.slice(0, 7);
  const sameY = a.slice(0, 4) === b.slice(0, 4);
  return `${fmt(a, same ? "d" : sameY ? "d MMM" : "d MMM yyyy", l)} – ${fmt(b, "d MMM yyyy", l)}`;
}

/** Wall-clock "now" at the trip's destination, as yyyy-MM-dd and HH:mm. */
export function zonedNow(timeZone: string, at = new Date()) {
  let parts: Intl.DateTimeFormatPart[];
  const opt = { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" } as const;
  try { parts = new Intl.DateTimeFormat("en-CA", { ...opt, timeZone }).formatToParts(at); } catch { parts = new Intl.DateTimeFormat("en-CA", opt).formatToParts(at); }
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { day: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}`, seconds: g("second") };
}

/** Milliseconds from now until a wall-clock moment in the given zone. */
export function msUntil(day: string, time: string, timeZone: string, at = new Date()) {
  const n = zonedNow(timeZone, at);
  return Date.parse(`${day}T${time.slice(0, 5)}:00Z`) - Date.parse(`${n.day}T${n.time}:${n.seconds}Z`);
}

export type Phase = "upcoming" | "active" | "past" | "cancelled";
export function phase(t: { start_date: string; end_date: string; timezone: string; status: string }, at = new Date()): Phase {
  if (t.status === "cancelled") return "cancelled";
  const d = zonedNow(t.timezone, at).day;
  return d < t.start_date ? "upcoming" : d > t.end_date ? "past" : "active";
}

// ───── programme conflicts ─────
export interface Slot { id: string; day: string; start_time: string | null; end_time: string | null; travel_minutes?: number | null; travelers?: string[] }
/** Two activities clash when their times overlap (travel time counts before the start) and they share someone. No list = everyone. */
export function findConflicts(slots: Slot[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (a: string, b: string) => out.set(a, [...(out.get(a) ?? []), b]);
  const timed = slots.filter((s) => s.start_time).map((s) => {
    const a = mins(s.start_time!);
    let b = s.end_time ? mins(s.end_time) : a + 1;
    if (b <= a) b += 1440; // runs past midnight
    const base = Date.parse(s.day + "T00:00:00Z") / 60000;
    return { s, a: base + a - (s.travel_minutes ?? 0), b: base + b };
  });
  for (let i = 0; i < timed.length; i++) for (let j = i + 1; j < timed.length; j++) {
    const x = timed[i], y = timed[j];
    if (x.a >= y.b || y.a >= x.b) continue;
    const p = x.s.travelers ?? [], q = y.s.travelers ?? [];
    if (p.length && q.length && !p.some((t) => q.includes(t))) continue;
    add(x.s.id, y.s.id); add(y.s.id, x.s.id);
  }
  return out;
}

// ───── smart dates ─────
export type Avail = "yes" | "maybe" | "no";
export interface DateOption { start: string; end: string; score: number; free: number; maybe: string[]; blocked: string[]; unknown: string[] }
/**
 * Ranks every window of `length` days. A day marked "no" blocks that member; "maybe" counts half,
 * an unmarked day a quarter (we do not know). Windows where nobody is blocked always rank first.
 */
export function suggestDates(members: string[], rows: { user_id: string; day: string; status: Avail }[], from: string, to: string, length: number, top = 5): DateOption[] {
  if (!members.length || length < 1) return [];
  const map = new Map(rows.map((r) => [`${r.user_id}|${r.day}`, r.status]));
  const all = days(from, to);
  const opts: DateOption[] = [];
  for (let i = 0; i + length <= all.length; i++) {
    const win = all.slice(i, i + length);
    const o: DateOption = { start: win[0], end: win[length - 1], score: 0, free: 0, maybe: [], blocked: [], unknown: [] };
    let pts = 0;
    for (const m of members) {
      const st = win.map((d) => map.get(`${m}|${d}`));
      if (st.includes("no")) { o.blocked.push(m); continue; }
      if (st.every((s) => s === "yes")) o.free++;
      else if (st.includes("maybe")) o.maybe.push(m);
      else o.unknown.push(m);
      pts += st.reduce((a, s) => a + (s === "yes" ? 1 : s === "maybe" ? 0.5 : 0.25), 0) / length;
    }
    o.score = Math.round((pts / members.length) * 100);
    if (o.free + o.maybe.length > 0) opts.push(o);
  }
  opts.sort((a, b) => a.blocked.length - b.blocked.length || b.score - a.score || a.start.localeCompare(b.start));
  const picked: DateOption[] = [];
  for (const o of opts) { // skip windows that mostly repeat a better one
    if (picked.some((p) => Math.abs(differenceInCalendarDays(parseISO(p.start), parseISO(o.start))) < Math.ceil(length / 2))) continue;
    picked.push(o);
    if (picked.length === top) break;
  }
  return picked;
}

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
