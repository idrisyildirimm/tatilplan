import "server-only";
import { addDays, formatISO, parseISO } from "date-fns";
import { adminClient } from "@/lib/supabase/server";
import { zonedNow } from "@/lib/dates";
import { remote } from "@/lib/remote";

const day = (d: Date) => formatISO(d, { representation: "date" });
/**
 * Between 20:00 and 22:59 at the trip's place, every member of a trip that is on tomorrow gets one note about tomorrow:
 * how many plans, the first one with its time, departures and check-ins, and the forecast. Deduplicated per trip and day,
 * so running this every 10 minutes sends it once.
 */
export async function eveningDigest(at = new Date()) {
  const db = adminClient();
  const { data: trips, error } = await db.from("trips").select("id,name,group_id,timezone,start_date,end_date,trip_destinations(lat,lng,status)")
    .neq("status", "cancelled").lte("start_date", day(addDays(at, 2))).gte("end_date", day(addDays(at, -1)));
  if (error) throw new Error(error.message);
  let sent = 0;
  for (const t of trips ?? []) {
    const now = zonedNow(t.timezone, at), hour = Number(now.time.slice(0, 2));
    if (hour < 20 || hour > 22) continue;
    const tomorrow = day(addDays(parseISO(now.day), 1));
    if (tomorrow < t.start_date || tomorrow > t.end_date) continue;
    const [{ data: acts }, { data: trans }, { data: hotels }, { data: members }] = await Promise.all([
      db.from("activities").select("title,start_time").eq("trip_id", t.id).eq("day", tomorrow).order("start_time", { nullsFirst: false }),
      db.from("transports").select("kind,from_place,to_place,depart_at").eq("trip_id", t.id).neq("status", "cancelled").gte("depart_at", `${tomorrow}T00:00`).lte("depart_at", `${tomorrow}T23:59`).order("depart_at"),
      db.from("hotels").select("name").eq("trip_id", t.id).eq("status", "booked").eq("check_in", tomorrow),
      db.from("group_members").select("user_id").eq("group_id", t.group_id),
    ]);
    const first = acts?.find((a) => a.start_time) ?? acts?.[0], go = trans?.[0];
    const place = (t.trip_destinations as { lat: number | null; lng: number | null; status: string }[]).find((d) => d.status === "chosen" && d.lat !== null && d.lng !== null);
    let weather: { max: number; min: number; rain: number | null } | null = null;
    if (place) try {
      const w = await remote<{ daily: { temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: (number | null)[] } }>(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.lat!.toFixed(2)}&longitude=${place.lng!.toFixed(2)}&timezone=auto&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&start_date=${tomorrow}&end_date=${tomorrow}`, 3600);
      weather = { max: Math.round(w.daily.temperature_2m_max[0]), min: Math.round(w.daily.temperature_2m_min[0]), rain: w.daily.precipitation_probability_max?.[0] ?? null };
    } catch { /* the note goes out without the forecast */ }
    const data = {
      title: t.name, day: tomorrow, count: acts?.length ?? 0,
      first: first ? { title: first.title, at: first.start_time?.slice(0, 5) ?? null } : null,
      depart: go ? { kind: go.kind, from: go.from_place, to: go.to_place, at: go.depart_at?.slice(11, 16) ?? null } : null,
      hotel: hotels?.[0]?.name ?? null, weather,
    };
    const rows = (members ?? []).map((m) => ({ user_id: m.user_id, group_id: t.group_id, trip_id: t.id, type: "tomorrow", data, link: `/app/trips/${t.id}/program?day=${tomorrow}`, dedupe_key: `tomorrow:${t.id}:${tomorrow}` }));
    if (!rows.length) continue;
    const { data: made, error: e } = await db.from("notifications").upsert(rows, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("id");
    if (e) throw new Error(e.message);
    sent += made?.length ?? 0;
  }
  return sent;
}
