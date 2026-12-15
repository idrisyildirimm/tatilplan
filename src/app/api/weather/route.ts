import { NextResponse, type NextRequest } from "next/server";
import { addDays, differenceInCalendarDays, formatISO, parseISO, subYears } from "date-fns";
import { fail, requireUser } from "@/lib/supabase/server";
import { coord, remote } from "@/lib/remote";

interface Daily { time: string[]; weather_code: number[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[]; precipitation_probability_max?: (number | null)[]; precipitation_sum?: (number | null)[] }
const D = /^\d{4}-\d{2}-\d{2}$/;
/** Open-Meteo. Within 15 days: forecast. Later: what was measured on the same dates last year, marked as such. */
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const p = req.nextUrl.searchParams, lat = coord(p.get("lat"), 90), lng = coord(p.get("lng"), 180), from = p.get("from") ?? "", to = p.get("to") ?? "";
  if (p.get("now") && lat !== null && lng !== null) { // conditions right now at the place, refreshed every 10 minutes
    try {
      const r = await remote<{ current: Record<string, number>; daily: Daily }>(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&timezone=auto&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1`, 600);
      const c = r.current;
      return NextResponse.json({ temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, code: c.weather_code, day: c.is_day === 1, max: r.daily.temperature_2m_max[0], min: r.daily.temperature_2m_min[0], rain: r.daily.precipitation_probability_max?.[0] ?? null, at: c.time });
    } catch (e) { return fail((e as Error).message, 502); }
  }
  if (lat === null || lng === null || !D.test(from) || !D.test(to)) return fail("bad_request");
  const d = (x: Date) => formatISO(x, { representation: "date" });
  const today = new Date(), last = d(addDays(today, 15)), now = d(today);
  const at = `latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&timezone=auto`;
  try {
    if (from <= last && to >= now) {
      const a = from < now ? now : from, b = to > last ? last : to;
      const r = await remote<{ daily: Daily; current?: { temperature_2m: number; weather_code: number } }>(`https://api.open-meteo.com/v1/forecast?${at}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&current=temperature_2m,weather_code&start_date=${a}&end_date=${b}`, 1800);
      return NextResponse.json({ kind: "forecast", current: from <= now ? r.current : undefined, days: r.daily.time.map((day, i) => ({ day, code: r.daily.weather_code[i], max: r.daily.temperature_2m_max[i], min: r.daily.temperature_2m_min[i], rain: r.daily.precipitation_probability_max?.[i] ?? null })) });
    }
    let back = 0, a = parseISO(from), b = parseISO(to);
    if (differenceInCalendarDays(b, a) > 31) b = addDays(a, 31);
    while (b > addDays(today, -7)) { a = subYears(a, 1); b = subYears(b, 1); back++; if (back > 5) return fail("bad_request"); }
    const r = await remote<{ daily: Daily }>(`https://archive-api.open-meteo.com/v1/archive?${at}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&start_date=${d(a)}&end_date=${d(b)}`, 86400 * 7);
    return NextResponse.json({ kind: back ? "history" : "measured", year: a.getFullYear(), days: r.daily.time.map((_, i) => ({ day: d(addDays(parseISO(from), i)), code: r.daily.weather_code[i], max: r.daily.temperature_2m_max[i], min: r.daily.temperature_2m_min[i], rain: null })) });
  } catch (e) { return fail((e as Error).message, 502); }
}
