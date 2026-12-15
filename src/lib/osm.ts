import "server-only";
import { remote } from "./remote";

// Overpass filters per category. Every result is a real OpenStreetMap object; missing facts stay empty.
export const F: Record<string, string[]> = {
  restaurant: ['["amenity"="restaurant"]'], cafe: ['["amenity"="cafe"]'], beach: ['["natural"="beach"]', '["leisure"="beach_resort"]'], nightlife: ['["amenity"~"^(nightclub|bar|pub)$"]'],
  hotel: ['["tourism"~"^(hotel|guest_house|hostel|motel|apartment|chalet)$"]'], transit: ['["amenity"~"^(bus_station|ferry_terminal)$"]', '["railway"~"^(station|halt)$"]', '["public_transport"="station"]'],
  museum: ['["tourism"~"^(museum|gallery)$"]'], historic: ['["historic"~"^(castle|fort|ruins|archaeological_site|monument|monastery|church|mosque|city_gate|building|tomb)$"]'], shopping: ['["shop"~"^(mall|department_store)$"]', '["amenity"="marketplace"]'],
  nature: ['["natural"~"^(peak|waterfall|cave_entrance|bay|spring)$"]', '["leisure"="nature_reserve"]', '["boundary"="national_park"]'], attraction: ['["tourism"~"^(attraction|viewpoint|zoo|aquarium)$"]'], entertainment: ['["leisure"~"^(water_park|amusement_arcade|bowling_alley|miniature_golf)$"]', '["tourism"="theme_park"]', '["amenity"~"^(cinema|theatre|casino)$"]'], airport: ['["aeroway"="aerodrome"]["iata"]'],
};
// The same categories as key:value pairs for Photon, used when Overpass is at capacity.
const TAGS: Record<string, string[]> = {
  hotel: ["tourism:hotel", "tourism:guest_house", "tourism:hostel", "tourism:motel", "tourism:apartment"], transit: ["amenity:bus_station", "amenity:ferry_terminal", "railway:station", "railway:halt"],
  restaurant: ["amenity:restaurant"], cafe: ["amenity:cafe"], beach: ["natural:beach", "leisure:beach_resort"], nightlife: ["amenity:nightclub", "amenity:bar", "amenity:pub"], museum: ["tourism:museum", "tourism:gallery"],
  historic: ["castle", "fort", "ruins", "archaeological_site", "monument", "monastery", "city_gate", "building", "tomb"].map((x) => `historic:${x}`), shopping: ["shop:mall", "shop:department_store", "amenity:marketplace"], nature: ["natural:peak", "natural:waterfall", "natural:cave_entrance", "natural:bay", "leisure:nature_reserve"],
  attraction: ["attraction", "viewpoint", "zoo", "aquarium"].map((x) => `tourism:${x}`), entertainment: ["leisure:water_park", "leisure:amusement_arcade", "leisure:bowling_alley", "tourism:theme_park", "amenity:cinema", "amenity:theatre", "amenity:casino"], airport: ["aeroway:aerodrome"],
};
interface El { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }
const http = (u?: string) => (u ? (/^https?:\/\//i.test(u) ? u : `https://${u}`) : null);
const file = (f: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f.replace(/^File:/, ""))}?width=640`;

/** Public Overpass servers are often full or unreachable; the first one that answers wins. */
const SERVERS = [process.env.OVERPASS_URL, "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass-api.de/api/interpreter"].filter(Boolean) as string[];
const down = new Map<string, number>(); // server -> time it failed; skipped for 10 minutes
async function overpass(q: string): Promise<{ elements: El[] }> {
  for (const url of SERVERS) {
    if (Date.now() - (down.get(url) ?? 0) < 600_000) continue;
    try { return await remote<{ elements: El[] }>(`${url}?data=${encodeURIComponent(q)}`, 86400, {}, 7000); } catch { down.set(url, Date.now()); }
  }
  throw new Error("source_unavailable");
}

/** Last resort: Nominatim's category search inside a box. Its policy allows one request a second, so calls queue. */
const PHRASES: Record<string, string[]> = {
  restaurant: ["restaurant"], cafe: ["cafe"], beach: ["beach"], nightlife: ["bar", "nightclub"], hotel: ["hotel", "guest house", "hostel"], transit: ["bus station", "train station", "ferry terminal"],
  museum: ["museum"], historic: ["castle", "ruins", "monument"], shopping: ["mall", "marketplace"], nature: ["park", "nature reserve"],
  attraction: ["attraction", "viewpoint"], entertainment: ["cinema", "theatre", "theme park"], airport: ["airport"],
};
let queue: Promise<unknown> = Promise.resolve();
const slot = () => { const next = queue.then(() => new Promise((r) => setTimeout(r, 1100))); queue = next; return next; };
async function nominatim(cat: string, lat: number, lng: number, radius: number): Promise<{ elements: El[] }> {
  type N = { osm_type: string; osm_id: number; lat: string; lon: string; name?: string; address?: Record<string, string>; extratags?: Record<string, string> | null };
  const dLat = radius / 111_320, dLng = radius / (111_320 * Math.cos((lat * Math.PI) / 180)), box = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map((x) => x.toFixed(4)).join(",");
  const out: El[] = [], seen = new Set<string>();
  let ok = false;
  for (const phrase of PHRASES[cat] ?? []) {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(phrase)}&format=jsonv2&viewbox=${box}&bounded=1&limit=40&extratags=1&addressdetails=1`;
    await slot();
    const list = await remote<N[]>(url, 86400, {}, 8000).catch(() => null);
    if (!list) continue;
    ok = true;
    for (const n of list) {
      const key = `${n.osm_type}/${n.osm_id}`;
      if (!n.name || seen.has(key)) continue;
      seen.add(key);
      const a = n.address ?? {}, tags: Record<string, string> = { ...(n.extratags ?? {}), name: n.name };
      if (a.road) tags["addr:street"] = a.road; if (a.house_number) tags["addr:housenumber"] = a.house_number; const city = a.city ?? a.town ?? a.village; if (city) tags["addr:city"] = city;
      out.push({ type: n.osm_type, id: n.osm_id, lat: Number(n.lat), lon: Number(n.lon), tags });
    }
  }
  if (!ok) throw new Error("source_unavailable");
  return { elements: out };
}
/** Fallback: Photon finds the objects, the OpenStreetMap API adds their tags (hours, phone, website). */
async function nearby(cat: string, lat: number, lng: number, radius: number): Promise<{ elements: El[] }> {
  type F = { properties: { osm_type: "N" | "W" | "R"; osm_id: number; name?: string; street?: string; housenumber?: string; city?: string }; geometry: { coordinates: [number, number] } };
  const { features } = await remote<{ features: F[] }>(`https://photon.komoot.io/reverse?lat=${lat.toFixed(3)}&lon=${lng.toFixed(3)}&radius=${radius / 1000}&limit=50${TAGS[cat].map((t) => `&osm_tag=${t}`).join("")}`, 86400);
  const kind = { N: "node", W: "way", R: "relation" } as const, tags = new Map<string, Record<string, string>>();
  await Promise.all((["N", "W", "R"] as const).map(async (k) => {
    const ids = [...new Set(features.filter((f) => f.properties.osm_type === k).map((f) => f.properties.osm_id))];
    if (ids.length) await remote<{ elements: El[] }>(`https://api.openstreetmap.org/api/0.6/${kind[k]}s.json?${kind[k]}s=${ids.join(",")}`, 86400 * 7).then((r) => r.elements.forEach((e) => tags.set(`${e.type}/${e.id}`, e.tags ?? {})), () => {});
  }));
  const seen = new Set<string>();
  return { elements: features.flatMap((f): El[] => {
    const p = f.properties, type = kind[p.osm_type], key = `${type}/${p.osm_id}`;
    if (!p.name || seen.has(key)) return [];
    seen.add(key);
    const base: Record<string, string> = { name: p.name };
    if (p.street) base["addr:street"] = p.street; if (p.housenumber) base["addr:housenumber"] = p.housenumber; if (p.city) base["addr:city"] = p.city;
    return [{ type, id: p.osm_id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], tags: { ...base, ...tags.get(key) } }];
  }) };
}
async function wikidataPhotos(ids: string[]): Promise<Record<string, string>> {
  const valid = [...new Set(ids)].filter((i) => /^Q\d+$/.test(i)).slice(0, 50);
  if (!valid.length) return {};
  try {
    const r = await remote<{ entities: Record<string, { claims?: { P18?: { mainsnak: { datavalue?: { value: string } } }[] } }> }>(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=${valid.join("|")}`, 86400 * 7);
    return Object.fromEntries(Object.entries(r.entities).flatMap(([k, v]) => { const f = v.claims?.P18?.[0]?.mainsnak.datavalue?.value; return f ? [[k, f]] : []; }));
  } catch { return {}; }
}

export interface OsmPlace { source: "osm"; source_id: string; source_url: string; name: string; category: string; address: string; lat: number | null; lng: number | null; opening_hours: string | null; price_range: string | null; website: string | null; booking_url: string | null; phone: string | null; photo_url: string | null; photo_credit: string | null; detail: string }
/** Named OpenStreetMap objects of one category around a point, best documented first. Throws `source_unavailable`. */
export async function findPlaces(cat: string, lat: number, lng: number, radius: number, l: "tr" | "en"): Promise<OsmPlace[]> {
  const q = `[out:json][timeout:20];(${F[cat].map((f) => `nwr${f}["name"](around:${radius},${lat.toFixed(3)},${lng.toFixed(3)});`).join("")});out center tags 300;`;
  const r = await overpass(q).catch(() => nearby(cat, lat, lng, radius)).catch(() => nominatim(cat, lat, lng, radius));
  const score = (t: Record<string, string>) => (t.wikidata ? 4 : 0) + (t.website || t["contact:website"] ? 2 : 0) + (t.opening_hours ? 1 : 0) + (t.phone || t["contact:phone"] ? 1 : 0);
  const els = r.elements.filter((e) => e.tags?.name).sort((a, b) => score(b.tags!) - score(a.tags!)).slice(0, 60);
  const photos = await wikidataPhotos(els.flatMap((e) => (e.tags!.wikidata && !e.tags!.wikimedia_commons?.startsWith("File:") ? [e.tags!.wikidata] : [])));
  return els.map((e) => {
    const t = e.tags!, f = t.wikimedia_commons?.startsWith("File:") ? t.wikimedia_commons : photos[t.wikidata];
    return {
      source: "osm", source_id: `${e.type}/${e.id}`, source_url: `https://www.openstreetmap.org/${e.type}/${e.id}`, name: t[`name:${l}`] || t.name, category: cat,
      address: [[t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(" "), t["addr:city"]].filter(Boolean).join(", "),
      lat: e.lat ?? e.center?.lat ?? null, lng: e.lon ?? e.center?.lon ?? null, opening_hours: t.opening_hours ?? null, price_range: t.price_range ?? t["price:range"] ?? null,
      website: http(t.website || t["contact:website"]), booking_url: http(t["reservation:website"] || t["booking:website"]), phone: t.phone || t["contact:phone"] || null,
      photo_url: f ? file(f) : null, photo_credit: f ? `Wikimedia Commons: ${f.replace(/^File:/, "")}` : null, detail: t.cuisine?.split(";").slice(0, 3).map((x) => x.trim().replace(/_/g, " ")).join(", ") ?? "",
    };
  });
}
