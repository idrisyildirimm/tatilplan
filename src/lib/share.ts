import { fmt, fmtRange, hm } from "./dates";
import type { Locale } from "./i18n";
import { fmtMoney } from "./money";
import type { Activity, Trip } from "./types";

/** Plain-text summaries for WhatsApp. */
export function settlementText({ trip, group, list, spent, l }: { trip: Trip; group: string; list: { from: string; to: string; amount: number }[]; spent: number; l: Locale }) {
  const T = (a: string, b: string) => (l === "tr" ? a : b), m = (n: number) => fmtMoney(n, trip.currency, l);
  return [`*${trip.name}* ${group && `(${group})`}`, `${T("Ortak harcama", "Shared spending")}: ${m(spent)}`, "", ...(list.length ? [T("Hesabı kapatmak için:", "To settle up:"), ...list.map((x) => `• ${x.from} ➜ ${x.to}: ${m(x.amount)}`)] : [T("Hesaplar denk, kimsenin borcu yok.", "All settled.")])].join("\n");
}
export function programText({ trip, activities, l, day }: { trip: Trip; activities: Activity[]; l: Locale; day?: string }) {
  const out = [`*${trip.name}*`, fmtRange(trip.start_date, trip.end_date, l)];
  for (const d of [...new Set(activities.map((a) => a.day))].sort()) {
    if (day && d !== day) continue;
    out.push("", `*${fmt(d, "d MMMM EEEE", l)}*`, ...activities.filter((a) => a.day === d).map((a) => `• ${a.start_time ? `${hm(a.start_time)}${a.end_time ? `–${hm(a.end_time)}` : ""} ` : ""}${a.title}${a.place_name && a.place_name !== a.title ? `, ${a.place_name}` : ""}`));
  }
  return out.join("\n");
}
