import { type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/server";
import { toCalendar, type IcsTrip } from "@/lib/exports";
import type { Activity, Hotel, Transport, Trip } from "@/lib/types";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * The calendar a phone subscribes to: every trip of the person's groups that has not ended more than 60 days ago.
 * The secret address is the only key, so it is never logged; renewing it in the profile cuts off the old one.
 */
export async function GET(_: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  if (!UUID.test(token)) return new Response("Not found", { status: 404 });
  const db = adminClient();
  const { data: feed } = await db.from("calendar_feeds").select("user_id").eq("token", token).maybeSingle();
  if (!feed) return new Response("Not found", { status: 404 });
  const { data: groups } = await db.from("group_members").select("group_id").eq("user_id", feed.user_id);
  const since = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
  const { data: trips } = await db.from("trips").select("*").in("group_id", (groups ?? []).map((g) => g.group_id)).neq("status", "cancelled").gte("end_date", since).order("start_date").limit(50);
  const ids = (trips ?? []).map((t) => t.id);
  const [{ data: acts }, { data: hotels }, { data: trans }] = ids.length ? await Promise.all([
    db.from("activities").select("*").in("trip_id", ids), db.from("hotels").select("*").in("trip_id", ids), db.from("transports").select("*").in("trip_id", ids),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const list: IcsTrip[] = ((trips ?? []) as Trip[]).map((trip) => ({
    trip, activities: ((acts ?? []) as Activity[]).filter((a) => a.trip_id === trip.id), hotels: ((hotels ?? []) as Hotel[]).filter((h) => h.trip_id === trip.id), transports: ((trans ?? []) as Transport[]).filter((x) => x.trip_id === trip.id),
  }));
  return new Response(toCalendar("TATİLPLANLA", list), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900", "Content-Disposition": 'inline; filename="tatilplanla.ics"' } });
}
