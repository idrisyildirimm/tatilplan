import { NextResponse, type NextRequest } from "next/server";
import { fail, requireUser } from "@/lib/supabase/server";
import { coord, remote } from "@/lib/remote";
import { haversine } from "@/lib/dates";

/** ?q=…            address or venue search (OpenStreetMap Nominatim)
 *  ?q=…&kind=city  city search with country and time zone (Open-Meteo / GeoNames) */
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const p = req.nextUrl.searchParams, q = (p.get("q") ?? "").trim().slice(0, 120), l = p.get("l") === "en" ? "en" : "tr";
  if (q.length < 2) return NextResponse.json({ hits: [] });
  try {
    if (p.get("kind") === "city") {
      const r = await remote<{ results?: { name: string; country?: string; country_code?: string; admin1?: string; latitude: number; longitude: number; timezone?: string }[] }>(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=${l}&format=json`, 86400 * 7);
      return NextResponse.json({ hits: (r.results ?? []).filter((c) => c.country).map((c) => ({ city: c.name, region: c.admin1 ?? "", country: c.country, country_code: c.country_code, lat: c.latitude, lng: c.longitude, timezone: c.timezone })) });
    }
    const lat = coord(p.get("lat"), 90), lng = coord(p.get("lng"), 180);
    const near = lat !== null && lng !== null ? `&viewbox=${lng - 1},${lat + 1},${lng + 1},${lat - 1}` : "";
    type H = { name?: string; display_name: string; lat: string; lon: string; category?: string; type?: string };
    const r = await remote<H[]>(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&accept-language=${l}&q=${encodeURIComponent(q)}${near}`, 86400 * 7);
    // seas and other open water are never a place you go to ("Karadeniz" otherwise lands mid-sea); nearer hits first
    const water = (h: H) => (h.category === "natural" && ["water", "bay", "strait", "coastline"].includes(h.type ?? "")) || ["sea", "ocean"].includes(h.type ?? "");
    const km = (h: H) => (lat !== null && lng !== null ? Math.round(haversine({ lat, lng }, { lat: Number(h.lat), lng: Number(h.lon) })) : null);
    const hits = r.filter((h) => !water(h)).map((h) => ({ label: h.name || h.display_name.split(",")[0], detail: h.display_name, lat: Number(h.lat), lng: Number(h.lon), km: km(h) }));
    if (lat !== null) hits.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
    return NextResponse.json({ hits: hits.slice(0, 6) });
  } catch (e) { return fail((e as Error).message, 502); }
}
