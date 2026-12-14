import { NextResponse, type NextRequest } from "next/server";
import { fail, requireUser } from "@/lib/supabase/server";
import { remote } from "@/lib/remote";

/** ?points=lng,lat;lng,lat&mode=car|foot  Road route from the public OSRM servers of openstreetmap.de. */
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const pts = (req.nextUrl.searchParams.get("points") ?? "").split(";").map((s) => s.split(",").map(Number));
  if (pts.length < 2 || pts.length > 20 || pts.some((x) => x.length !== 2 || !x.every(Number.isFinite) || Math.abs(x[0]) > 180 || Math.abs(x[1]) > 90)) return fail("bad_request");
  const foot = req.nextUrl.searchParams.get("mode") === "foot";
  try {
    const r = await remote<{ code: string; routes: { distance: number; duration: number; geometry: unknown; legs: { distance: number; duration: number }[] }[] }>(
      `https://routing.openstreetmap.de/routed-${foot ? "foot" : "car"}/route/v1/driving/${pts.map((x) => x.map((n) => n.toFixed(5)).join(",")).join(";")}?overview=full&geometries=geojson`, 86400);
    const x = r.routes?.[0];
    if (!x) return fail("no_route", 404);
    return NextResponse.json({ distance: x.distance, duration: x.duration, geometry: x.geometry, legs: x.legs.map((g) => ({ distance: g.distance, duration: g.duration })) });
  } catch (e) { return fail((e as Error).message, 502); }
}
