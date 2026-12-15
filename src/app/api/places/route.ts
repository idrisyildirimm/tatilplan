import { NextResponse, type NextRequest } from "next/server";
import { fail, requireUser } from "@/lib/supabase/server";
import { coord } from "@/lib/remote";
import { F, findPlaces } from "@/lib/osm";

/** Real places of one category around a point, from OpenStreetMap. Missing facts stay empty. */
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const p = req.nextUrl.searchParams, lat = coord(p.get("lat"), 90), lng = coord(p.get("lng"), 180), cat = p.get("category") ?? "";
  if (lat === null || lng === null || !F[cat]) return fail("bad_request");
  const radius = Math.min(Math.max(Number(p.get("radius")) || 5000, 500), cat === "airport" ? 100000 : 30000);
  try { return NextResponse.json({ places: await findPlaces(cat, lat, lng, radius, p.get("l") === "en" ? "en" : "tr") }); }
  catch (e) { return fail((e as Error).message, 502); }
}
