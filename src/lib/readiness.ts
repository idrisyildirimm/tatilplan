import { days, findConflicts, fmt } from "./dates";
import type { Activity, Destination, Doc, Hotel, Payment, Task, Transport } from "./types";

export interface ReadyInput {
  trip: { start_date: string; end_date: string; budget: number }; today: string; people: { id: string }[]; destinations: Pick<Destination, "status">[];
  hotels: Pick<Hotel, "id" | "name" | "status" | "check_in" | "check_out">[]; transports: Pick<Transport, "id" | "kind" | "status" | "from_place" | "to_place">[]; docs: Pick<Doc, "hotel_id" | "transport_id">[];
  activities: (Pick<Activity, "id" | "day" | "start_time" | "end_time" | "travel_minutes" | "title">)[]; participants: { activity_id: string; traveler_id: string }[]; tasks: Pick<Task, "done" | "due_on">[]; overdue: Pick<Payment, "title">[]; guests: { traveler_id: string }[];
}
export interface ReadyItem { id: string; level: "bad" | "warn" | "info"; tr: string; en: string; section: string }

/** What is still missing, worked out only from the group's own records. Used by the dashboard, checklist and assistant. */
export function readiness(i: ReadyInput, l = "tr"): ReadyItem[] {
  const out: ReadyItem[] = [], add = (id: string, level: ReadyItem["level"], section: string, tr: string, en: string) => out.push({ id, level, section, tr, en });
  if (!i.destinations.some((d) => d.status === "chosen")) add("destination", "warn", "destinations", "Gidilecek şehir henüz seçilmedi", "No destination chosen yet");
  if (!i.people.length) add("people", "warn", "settings", "Katılımcılar seçilmedi", "No travellers selected");
  if (!(Number(i.trip.budget) > 0)) add("budget", "info", "settings", "Toplam bütçe belirlenmedi", "No total budget set");
  const booked = i.hotels.filter((h) => h.status === "booked"), nightsList = days(i.trip.start_date, i.trip.end_date).slice(0, -1);
  const open = nightsList.filter((d) => !booked.some((h) => h.check_in && h.check_out && h.check_in <= d && d < h.check_out));
  if (nightsList.length && open.length) add("nights", "bad", "hotels", open.length === nightsList.length ? "Konaklama rezervasyonu yok" : `${open.length} gece için konaklama yok (ilki ${fmt(open[0], "d MMM", l)})`, open.length === nightsList.length ? "No accommodation booked" : `${open.length} nights without accommodation (first: ${fmt(open[0], "d MMM", l)})`);
  const tb = i.transports.filter((x) => x.status === "booked");
  if (!tb.length) add("transport", "warn", "transport", "Onaylanmış ulaşım yok", "No confirmed transport");
  for (const h of booked) if (!i.docs.some((d) => d.hotel_id === h.id)) add(`doc-${h.id}`, "warn", "documents", `${h.name} için rezervasyon belgesi yok`, `No booking document for ${h.name}`);
  for (const x of tb) if (["flight", "bus", "train", "ferry"].includes(x.kind) && !i.docs.some((d) => d.transport_id === x.id)) add(`doc-${x.id}`, "warn", "documents", `${x.from_place} – ${x.to_place} için bilet yüklenmedi`, `No ticket uploaded for ${x.from_place} – ${x.to_place}`);
  if (booked.length && i.people.length) { const n = i.people.filter((p) => !i.guests.some((g) => g.traveler_id === p.id)).length; if (n) add("rooms", "info", "hotels", `${n} kişinin odası belli değil`, `${n} people without a room`); }
  for (const p of i.overdue) add(`pay-${p.title}`, "bad", "finance", `${p.title} ödemesinin tarihi geçti`, `${p.title} is overdue`);
  const late = i.tasks.filter((t) => !t.done && t.due_on && t.due_on < i.today).length;
  if (late) add("tasks", "warn", "tasks", `${late} görevin tarihi geçti`, `${late} overdue tasks`);
  const slots = i.activities.map((a) => ({ ...a, travelers: i.participants.filter((p) => p.activity_id === a.id).map((p) => p.traveler_id) })), clash = findConflicts(slots).size;
  if (clash) add("clash", "warn", "program", `Programda ${clash} aktivite çakışıyor`, `${clash} activities clash`);
  const empty = days(i.trip.start_date, i.trip.end_date).filter((d) => !i.activities.some((a) => a.day === d));
  if (empty.length) add("empty", "info", "program", `${empty.length} günün programı boş`, `${empty.length} days without a plan`);
  return out;
}
