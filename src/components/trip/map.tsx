"use client";
import { AlertTriangle, Car, Footprints, Loader2, LocateFixed, Map as MapIcon, Navigation, Plane, Plus, Search } from "lucide-react";
import { useTheme } from "next-themes";
import * as maplibre from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { act, api, useApi } from "@/lib/data";
import { days, fmt, haversine, hm, zonedNow } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { PLACE_CATS } from "@/lib/labels";
import { useTrip } from "@/lib/trip";
import { useActivities, useHotels, usePlaces, useTransports } from "@/lib/trip-data";
import { sb } from "@/lib/supabase/client";
import { cn, safeUrl } from "@/lib/utils";
import { Button } from "../ui/button";
import { Empty, SectionHead, Segmented } from "../ui/misc";
import { directionsUrl } from "./link";
import { ShareControl, useLiveLocations } from "./live-location";

maplibre.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
interface Pin { id: string; name: string; sub: string; lat: number; lng: number; kind: string; color: string; n?: number }
const COLORS: Record<string, string> = { hotel: "#b81d65", food: "#9a4d08", sight: "#1d4e9e", airport: "#12213a", activity: "#17724f" };
const kindOf = (c: string) => (["restaurant", "cafe", "nightlife"].includes(c) ? "food" : c === "airport" ? "airport" : "sight");
/** A real OpenStreetMap object from /api/places. */
type Hit = { source: string; source_id: string; source_url: string; name: string; category: string; address: string; lat: number | null; lng: number | null; opening_hours: string | null; price_range: string | null; website: string | null; booking_url: string | null; phone: string | null; photo_url: string | null; photo_credit: string | null; detail?: string };
type Near = Hit & { lat: number; lng: number; km: number };
/** Which OpenStreetMap categories each map layer looks up, and how far. */
const NEAR: Record<string, [string, number][]> = { hotel: [["hotel", 4000]], food: [["restaurant", 2500], ["cafe", 2000]], sight: [["attraction", 6000], ["museum", 6000], ["historic", 6000]], airport: [["airport", 80000], ["transit", 8000]] };
const dist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

export function TripMap() {
  const { trip, chosen } = useTrip(), { t, l } = useI18n(), { resolvedTheme } = useTheme(), box = useRef<HTMLDivElement>(null), map = useRef<maplibre.Map | null>(null), marks = useRef<maplibre.Marker[]>([]), me = useRef<maplibre.Marker | null>(null);
  const hotels = useHotels().rows, places = usePlaces().rows, trans = useTransports().rows, { activities } = useActivities(), today = zonedNow(trip.timezone).day, [off, setOff] = useState<string[]>([]), [day, setDay] = useState<string>(today >= trip.start_date && today <= trip.end_date ? today : ""), [mode, setMode] = useState<"car" | "foot">("car"), [ready, setReady] = useState(0), [failed, setFailed] = useState(false), [near, setNear] = useState<Record<string, Near[]>>({}), [loadingK, setLoadingK] = useState<string[]>([]), [moved, setMoved] = useState(false), [area, setArea] = useState<{ lat: number; lng: number } | null>(null), nearMarks = useRef<maplibre.Marker[]>([]);
  const pins = useMemo<Pin[]>(() => {
    const out: Pin[] = [];
    if (day) {
      const h = hotels.find((x) => x.status === "booked" && x.lat && x.check_in && x.check_out && x.check_in <= day && day <= x.check_out);
      const own = activities.filter((a) => a.day === day && a.lat && a.lng);
      // skip the hotel as a separate stop when the day already starts there
      if (h && !(own[0] && haversine({ lat: h.lat!, lng: h.lng! }, { lat: own[0].lat!, lng: own[0].lng! }) < 0.15)) out.push({ id: h.id, name: h.name, sub: t("Otel", "Hotel"), lat: h.lat!, lng: h.lng!, kind: "hotel", color: COLORS.hotel });
      own.forEach((a, i) => out.push({ id: a.id, name: a.title, sub: [hm(a.start_time), a.place_name].filter(Boolean).join(" "), lat: a.lat!, lng: a.lng!, kind: "activity", color: COLORS.activity, n: i + 1 }));
      return out;
    }
    hotels.filter((h) => h.status !== "rejected" && h.lat && h.lng).forEach((h) => out.push({ id: h.id, name: h.name, sub: t("Otel", "Hotel"), lat: h.lat!, lng: h.lng!, kind: "hotel", color: COLORS.hotel }));
    places.filter((p) => p.lat && p.lng).forEach((p) => { const k = kindOf(p.category); out.push({ id: p.id, name: p.name, sub: (PLACE_CATS[p.category] ?? PLACE_CATS.other)[l], lat: p.lat!, lng: p.lng!, kind: k, color: COLORS[k] }); });
    trans.filter((x) => x.status !== "cancelled").forEach((x) => { if (x.from_lat && x.from_lng) out.push({ id: x.id + "f", name: x.from_place, sub: t("Kalkış", "Departure"), lat: x.from_lat, lng: x.from_lng, kind: "airport", color: COLORS.airport }); if (x.to_lat && x.to_lng) out.push({ id: x.id + "t", name: x.to_place, sub: t("Varış", "Arrival"), lat: x.to_lat, lng: x.to_lng, kind: "airport", color: COLORS.airport }); });
    activities.filter((a) => a.lat && a.lng && !places.some((p) => p.id === a.place_id)).forEach((a) => out.push({ id: a.id, name: a.title, sub: fmt(a.day, "d MMM", l), lat: a.lat!, lng: a.lng!, kind: "activity", color: COLORS.activity }));
    return out.filter((p) => p.kind !== "activity" || !off.includes(p.kind));
  }, [day, hotels, places, trans, activities, off, l]); // eslint-disable-line react-hooks/exhaustive-deps
  const stops = day ? pins.slice(0, 20) : [], route = useApi<{ distance: number; duration: number; geometry: GeoJSON.Geometry; legs: { distance: number; duration: number }[] }>(stops.length > 1 ? `/api/route-plan?mode=${mode}&points=${stops.map((p) => `${p.lng},${p.lat}`).join(";")}` : null);
  const center = chosen.find((c) => c.lat && c.lng), any = !!center || pins.length > 0;
  // a pin far from every chosen city is almost always a mistyped address (say "Karadeniz", which finds the middle of the sea)
  const cities = chosen.filter((c) => c.lat && c.lng).map((c) => ({ lat: c.lat!, lng: c.lng! })), far = (p: { lat: number; lng: number }) => cities.length > 0 && Math.min(...cities.map((c) => haversine(c, p))) > 150;
  const strays = pins.filter(far);
  // distances are measured from the booked hotel when there is one, else from the city centre
  const stay = hotels.find((h) => h.status === "booked" && h.lat && h.lng), from = stay ? { lat: stay.lat!, lng: stay.lng!, label: t("otele", "from the hotel") } : center ? { lat: center.lat!, lng: center.lng!, label: t("merkeze", "from the centre") } : null;
  async function load(kind: string, at: { lat: number; lng: number }) {
    setLoadingK((k) => [...k, kind]);
    const got = await Promise.all(NEAR[kind].map(([c, r]) => api<{ places: Hit[] }>(`/api/places?lat=${at.lat}&lng=${at.lng}&category=${c}&radius=${r}&l=${l}`).then((x) => x.places, () => null)));
    setLoadingK((k) => k.filter((x) => x !== kind));
    if (got.every((g) => g === null)) { toast.error(t("Harita verisi şu an alınamadı. Biraz sonra tekrar dene.", "Map data is unavailable right now. Try again shortly.")); return; }
    const seen = new Set<string>(), ref = from ?? at;
    const list = got.flat().flatMap((h): Near[] => (h && h.lat !== null && h.lng !== null && !seen.has(h.source_id) && !seen.has(`${h.name}|${h.lat.toFixed(3)}|${h.lng.toFixed(3)}`) && seen.add(h.source_id).add(`${h.name}|${h.lat.toFixed(3)}|${h.lng.toFixed(3)}`) ? [{ ...h, lat: h.lat, lng: h.lng, km: haversine(ref, { lat: h.lat, lng: h.lng }) }] : [])).sort((a, b) => a.km - b.km).slice(0, 30);
    setNear((n) => ({ ...n, [kind]: list }));
  }
  const here = () => { const c = map.current?.getCenter(); return c ? { lat: c.lat, lng: c.lng } : from ?? (center ? { lat: center.lat!, lng: center.lng! } : null); };
  const toggle = (kind: string) => { if (near[kind]) { setNear(({ [kind]: _, ...rest }) => rest); return; } const at = area ?? from ?? here(); if (at) void load(kind, at); }; // around the hotel or city first; "Search this area" moves it
  const savedIds = new Set(places.map((p) => p.source_id)), savedHotel = (h: Near) => hotels.some((x) => x.name.trim().toLocaleLowerCase() === h.name.trim().toLocaleLowerCase() && (!x.lat || !x.lng || haversine({ lat: x.lat, lng: x.lng }, h) < 0.3));
  const keep = (kind: string, h: Near) => kind === "hotel"
    ? act(sb().from("hotels").insert({ trip_id: trip.id, name: h.name.slice(0, 160), address: h.address, lat: h.lat, lng: h.lng, phone: h.phone, booking_url: safeUrl(h.booking_url ?? h.website) ?? null, currency: trip.currency, notes: t("Haritadan eklendi (OpenStreetMap). Fiyat ve müsaitliği kontrol et.", "Added from the map (OpenStreetMap). Check price and availability.") }), ["hotels"], t("Otel seçeneklerine eklendi", "Added to hotel options"))
    : act(sb().from("places").insert({ trip_id: trip.id, source: h.source, source_id: h.source_id, source_url: h.source_url, name: h.name, category: h.category === "transit" ? "other" : h.category, address: h.address, lat: h.lat, lng: h.lng, opening_hours: h.opening_hours, price_range: h.price_range, website: h.website, booking_url: h.booking_url, phone: h.phone, photo_url: h.photo_url, photo_credit: h.photo_credit }), ["places"], t("Mekân listesine eklendi", "Added to places"));
  const catName = (c: string) => c === "hotel" ? t("Konaklama", "Accommodation") : c === "transit" ? t("Otogar, istasyon, iskele", "Bus, train or ferry station") : (PLACE_CATS[c] ?? PLACE_CATS.other)[l];
  const saved = Object.fromEntries(Object.entries(near).flatMap(([k, v]) => v.map((h) => [h.source_id, k === "hotel" ? savedHotel(h) : savedIds.has(h.source_id)])));
  const nearSig = Object.entries(near).map(([k, v]) => k + v.length).join() + savedIds.size + hotels.length;

  useEffect(() => {
    if (!box.current || !any) return;
    let m: maplibre.Map;
    try { m = new maplibre.Map({ container: box.current, style: `https://tiles.openfreemap.org/styles/${resolvedTheme === "dark" ? "dark" : "liberty"}`, center: center ? [center.lng!, center.lat!] : [33, 35], zoom: 10, attributionControl: { compact: true }, cooperativeGestures: matchMedia("(pointer: coarse)").matches, locale: { "CooperativeGesturesHandler.MobileHelpText": t("Haritayı iki parmakla kaydır", "Use two fingers to move the map") } }); } catch { setTimeout(() => setFailed(true)); return; }
    m.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right"); m.addControl(new maplibre.FullscreenControl(), "top-right");
    m.on("style.load", () => setReady((n) => n + 1)); map.current = m;
    return () => { m.remove(); map.current = null; };
  }, [any, resolvedTheme]); // eslint-disable-line react-hooks/exhaustive-deps
  const sig = pins.map((p) => `${p.id}${p.lat}${p.n}`).join();
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    marks.current.forEach((x) => x.remove());
    marks.current = pins.map((p) => {
      const el = document.createElement("button"); el.type = "button"; el.setAttribute("aria-label", `${p.name}, ${p.sub}`);
      el.style.cssText = `display:grid;place-items:center;width:30px;height:30px;border-radius:50% 50% 50% 4px;border:2.5px solid #fff;background:${p.color};color:#fff;font:700 13px var(--font-sans);box-shadow:0 2px 8px rgb(0 0 0/.35)`; el.textContent = p.n ? String(p.n) : p.kind === "hotel" ? "H" : "";
      const body = document.createElement("div"), b = document.createElement("b"), s = document.createElement("div"), a = document.createElement("a"); b.textContent = p.name; s.textContent = p.sub; a.textContent = t("Yol tarifi al", "Get directions"); a.href = directionsUrl(p); a.target = "_blank"; a.rel = "noreferrer"; a.style.cssText = "color:var(--primary);font-weight:600"; body.append(b, s, a);
      return new maplibre.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).setPopup(new maplibre.Popup({ offset: 30, closeButton: false }).setDOMContent(body)).addTo(m);
    });
    // frame the cities and what is near them; strays get a warning instead of pulling the map out to sea
    const fit = [...(day ? [] : cities), ...pins.filter((p) => !far(p))];
    if (fit.length) { const b = new maplibre.LngLatBounds(); fit.forEach((p) => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 70, maxZoom: fit.length === 1 ? 12 : 14, duration: 500 }); }
    else if (pins.length) { const b = new maplibre.LngLatBounds(); pins.forEach((p) => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 70, maxZoom: 12, duration: 500 }); }
  }, [sig, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const data = { type: "Feature" as const, properties: {}, geometry: route.data?.geometry ?? { type: "LineString" as const, coordinates: [] } }, src = m.getSource("route") as maplibre.GeoJSONSource | undefined;
    if (src) src.setData(data); else { m.addSource("route", { type: "geojson", data }); m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": resolvedTheme === "dark" ? "#f57bb0" : "#b81d65", "line-width": 5, "line-opacity": 0.85 } }); }
    if (route.data?.geometry.type === "LineString") { const b = new maplibre.LngLatBounds(); route.data.geometry.coordinates.forEach((c) => b.extend(c as [number, number])); stops.forEach((p) => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 50, maxZoom: 15, duration: 500 }); }
  }, [route.data, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // people sharing their location right now, as round initials
  const live = useLiveLocations(), liveMarks = useRef<maplibre.Marker[]>([]), { userName } = useTrip(), liveSig = live.map((x) => `${x.user_id}${x.lat}${x.lng}`).join();
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    liveMarks.current.forEach((x) => x.remove());
    liveMarks.current = live.map((x) => {
      const el = document.createElement("div"), name = userName(x.user_id);
      el.style.cssText = "display:grid;place-items:center;width:34px;height:34px;border-radius:50%;border:3px solid #fff;background:#16a34a;color:#fff;font:700 12px var(--font-sans);box-shadow:0 0 0 6px rgb(22 163 74/.25),0 2px 8px rgb(0 0 0/.35)";
      el.textContent = name.split(" ").map((w) => w[0]).join("").slice(0, 2).toLocaleUpperCase(l);
      const body = document.createElement("div"), b = document.createElement("b"), s2 = document.createElement("div"), a = document.createElement("a");
      b.textContent = name; s2.textContent = new Date(x.updated_at).toLocaleTimeString(l, { hour: "2-digit", minute: "2-digit" }); a.textContent = t("Yanına git", "Walk there"); a.href = directionsUrl({ lat: x.lat, lng: x.lng, name }); a.target = "_blank"; a.rel = "noreferrer"; a.style.cssText = "color:var(--primary);font-weight:600"; body.append(b, s2, a);
      return new maplibre.Marker({ element: el }).setLngLat([x.lng, x.lat]).setPopup(new maplibre.Popup({ offset: 20, closeButton: false }).setDOMContent(body)).addTo(m);
    });
  }, [liveSig, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    nearMarks.current.forEach((x) => x.remove());
    nearMarks.current = Object.entries(near).flatMap(([kind, list]) => list.map((h) => {
      const el = document.createElement("button"); el.type = "button"; el.setAttribute("aria-label", `${h.name}, ${catName(h.category)}`);
      el.style.cssText = `width:18px;height:18px;border-radius:50%;border:3px solid ${COLORS[kind]};background:#fff;box-shadow:0 1px 5px rgb(0 0 0/.35);cursor:pointer`;
      const body = document.createElement("div"); body.style.cssText = "display:grid;gap:4px;min-width:180px;color:#12213a";
      const b = document.createElement("b"); b.textContent = h.name;
      const s = document.createElement("div"); s.style.cssText = "font-size:12px;color:#4b5b73"; s.textContent = [catName(h.category), h.detail, from ? `${dist(h.km * 1000)} ${from.label}` : ""].filter(Boolean).join(", ");
      body.append(b, s);
      if (h.opening_hours) { const o = document.createElement("div"); o.style.cssText = "font-size:12px"; o.textContent = h.opening_hours; body.append(o); }
      const row = document.createElement("div"); row.style.cssText = "display:flex;gap:12px;margin-top:4px;font-weight:600";
      const done = kind === "hotel" ? savedHotel(h) : savedIds.has(h.source_id);
      const add = document.createElement("button"); add.type = "button"; add.textContent = done ? t("Listede", "Saved") : kind === "hotel" ? t("Otellere ekle", "Add to hotels") : t("Listeye ekle", "Save"); add.disabled = done; add.style.cssText = `color:${done ? "#17724f" : "#1d4e9e"};font-weight:600`;
      add.onclick = () => { add.disabled = true; void keep(kind, h); };
      const go = document.createElement("a"); go.textContent = t("Yol tarifi", "Directions"); go.href = directionsUrl(h); go.target = "_blank"; go.rel = "noreferrer"; go.style.cssText = "color:#1d4e9e";
      row.append(add, go); body.append(row);
      return new maplibre.Marker({ element: el }).setLngLat([h.lng, h.lat]).setPopup(new maplibre.Popup({ offset: 14, closeButton: false }).setDOMContent(body)).addTo(m);
    }));
    const all = Object.values(near).flat();
    if (all.length) { const b = new maplibre.LngLatBounds(); all.slice(0, 40).forEach((h) => b.extend([h.lng, h.lat])); pins.forEach((p) => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 60, maxZoom: 15, duration: 500 }); }
  }, [nearSig, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const f = (e: { originalEvent?: unknown }) => { if (e.originalEvent) setMoved(true); };
    m.on("moveend", f); return () => { m.off("moveend", f); };
  }, [ready]);
  const fly = useCallback((at: { lat: number; lng: number }) => { map.current?.flyTo({ center: [at.lng, at.lat], zoom: 16 }); box.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, []);
  const again = () => { const at = here(); if (!at) return; setMoved(false); setArea(at); Object.keys(near).forEach((k) => void load(k, at)); };
  const locate = () => navigator.geolocation.getCurrentPosition((p) => { const at: [number, number] = [p.coords.longitude, p.coords.latitude], m = map.current; if (!m) return; me.current?.remove(); me.current = new maplibre.Marker({ color: "#f0b429" }).setLngLat(at).addTo(m); m.flyTo({ center: at, zoom: 14 }); }, () => toast.error(t("Konum alınamadı. Tarayıcı iznini kontrol et.", "Could not get your location. Check the browser permission.")));
  const groups = [["hotel", t("Oteller", "Hotels")], ["food", t("Yeme içme", "Food")], ["sight", t("Gezilecek yerler", "Sights")], ["airport", t("Havalimanı ve durak", "Airports and stops")], ["activity", t("Aktiviteler", "Activities")]];
  return (
    <>
      <SectionHead title={t("Harita", "Map")}><select aria-label={t("Gün seç", "Choose a day")} value={day} onChange={(e) => setDay(e.target.value)} className="h-11 rounded-control border bg-surface px-3 text-sm font-medium"><option value="">{t("Bütün tatil", "Whole trip")}</option>{days(trip.start_date, trip.end_date).map((d) => <option key={d} value={d}>{t(`${fmt(d, "d MMMM EEE", l)} rotası`, `Route for ${fmt(d, "EEE d MMMM", l)}`)}</option>)}</select>{day && <Segmented label={t("Ulaşım şekli", "Travel mode")} value={mode} onChange={setMode} items={[{ value: "car", label: <><Car />{t("Araç", "Car")}</> }, { value: "foot", label: <><Footprints />{t("Yürüyüş", "Walk")}</> }]} />}<Button variant="outline" size="icon" aria-label={t("Konumumu göster", "Show my location")} onClick={locate}><LocateFixed /></Button></SectionHead>
      {<><div className="scroll-x mb-2 flex gap-2">{groups.filter(([k]) => !day || k in NEAR).map(([k, n]) => { const isNear = k in NEAR, on = isNear ? !!near[k] : !off.includes(k), busy = loadingK.includes(k); return <button key={k} type="button" aria-pressed={on} onClick={() => (isNear ? toggle(k) : setOff(off.includes(k) ? off.filter((x) => x !== k) : [...off, k]))} className={cn("flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors", on ? "border-transparent text-white" : "bg-surface hover:bg-raised")} style={on ? { background: COLORS[k] } : undefined}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : <i className="size-3 rounded-full ring-2 ring-white" style={{ background: COLORS[k] }} />}{n}{near[k] && <span className="num opacity-90">{near[k].length}</span>}</button>; })}</div>
        <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">{t("Oteller, yeme içme, gezilecek yerler ve havalimanı/durak düğmelerine dokununca çevredeki gerçek yerler haritada görünür. Kaynak: OpenStreetMap.", "Tap hotels, food, sights or airports and stops to show real places nearby. Source: OpenStreetMap.")}{moved && Object.keys(near).length > 0 && <Button size="sm" variant="outline" onClick={again}><Search />{t("Bu bölgede ara", "Search this area")}</Button>}</p></>}
      <ShareControl />
      {strays.length > 0 && <p role="note" className="mb-3 flex gap-2 rounded-xl bg-warn/12 p-3 text-sm text-warn"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><span>{t(`Şu yerlerin konumu tatil şehrinden çok uzakta: ${strays.map((p) => `${p.name} (${Math.round(Math.min(...cities.map((c) => haversine(c, p))))} km)`).join(", ")}. Adres yanlış seçilmiş olabilir. Program ya da ilgili bölümden düzenleyip doğru yeri seç.`, `These are very far from the trip's city: ${strays.map((p) => `${p.name} (${Math.round(Math.min(...cities.map((c) => haversine(c, p))))} km)`).join(", ")}. The address was probably mis-picked. Edit it in the programme or its section.`)}</span></p>}
      {!any ? <Empty icon={MapIcon} title={t("Haritada gösterilecek yer yok", "Nothing to show yet")} body={t("Bir şehir ekle ya da otel ve aktivitelerin adresini arayarak seç.", "Add a city, or pick addresses for hotels and activities.")} /> : failed ? <Empty icon={MapIcon} title={t("Bu tarayıcı haritayı gösteremiyor", "This browser cannot show the map")} body={t("Aşağıdaki liste ve yol tarifleri çalışmaya devam eder.", "The list and directions below still work.")} /> : <div ref={box} role="region" aria-label={t("Tatil haritası", "Trip map")} className="h-[min(62dvh,36rem)] overflow-hidden rounded-photo border" />}
      {day && <div className="mt-4">{stops.length < 2 ? <p className="text-sm text-muted">{t("Rota için bu günde konumu olan en az iki durak olmalı.", "A route needs at least two stops with a location on this day.")}</p> : route.loading ? <p className="text-sm text-muted">{t("Rota hesaplanıyor", "Working out the route")}</p> : route.data ? <p className="num font-semibold">{t("Toplam", "Total")} {dist(route.data.distance)}, {Math.round(route.data.duration / 60)} {t("dk", "min")}<span className="font-normal text-muted"> ({t("trafik hariç", "without traffic")})</span></p> : <p className="text-sm text-warn">{t("Yol rotası alınamadı, kuş uçuşu uzaklıklar gösteriliyor.", "No road route available. Straight-line distances are shown.")}</p>}</div>}
      <ol className="mt-4 grid gap-2 md:grid-cols-2">{pins.map((p, i) => { const leg = day && i > 0 ? route.data?.legs[i - 1] : undefined; return <li key={p.id} className="flex items-center gap-3 rounded-xl border bg-surface p-3"><button aria-label={`${p.n ? `${p.n}, ` : ""}${t(`${p.name} haritada göster`, `Show ${p.name} on the map`)}`} onClick={() => { map.current?.flyTo({ center: [p.lng, p.lat], zoom: 15 }); box.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }} className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ background: p.color }}>{p.n ?? (p.kind === "airport" ? <Plane className="size-4" /> : p.kind === "hotel" ? "H" : "")}</button><div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name}</p><p className="num truncate text-[13px] text-muted">{[p.sub, leg ? `${dist(leg.distance)}, ${Math.round(leg.duration / 60)} ${t("dk", "min")}` : day && i > 0 ? dist(haversine(pins[i - 1], p) * 1000) : !day && center ? t(`merkeze ${dist(haversine({ lat: center.lat!, lng: center.lng! }, p) * 1000)}`, `${dist(haversine({ lat: center.lat!, lng: center.lng! }, p) * 1000)} from the centre`) : ""].filter(Boolean).join(", ")}</p></div><Button asChild variant="ghost" size="iconSm"><a href={directionsUrl(p)} target="_blank" rel="noreferrer" aria-label={t(`${p.name} için yol tarifi`, `Directions to ${p.name}`)}><Navigation /></a></Button></li>; })}</ol>
      {<NearbyLists near={near} saved={saved} names={Object.fromEntries(groups)} describe={(h) => [catName(h.category), from ? `${dist(h.km * 1000)} ${from.label}` : ""].filter(Boolean).join(", ")} onKeep={(k, h) => void keep(k, h)} onFly={fly} />}
    </>
  );
}

function NearbyLists({ near, saved, names, describe, onKeep, onFly }: { near: Record<string, Near[]>; saved: Record<string, boolean>; names: Record<string, string>; describe: (h: Near) => string; onKeep: (kind: string, h: Near) => void; onFly: (h: Near) => void }) {
  const { t } = useI18n();
  return Object.entries(near).filter(([, v]) => v.length).map(([k, list]) => (
    <section key={k} className="mt-6"><h3 className="mb-2 flex items-center gap-2"><i className="size-3 rounded-full" style={{ background: COLORS[k] }} />{names[k]} <span className="text-sm font-normal text-muted">{t("çevrede, yakından uzağa", "nearby, closest first")}</span></h3>
      <ul className="grid gap-2 md:grid-cols-2">{list.slice(0, 12).map((h) => <li key={h.source_id} className="flex items-center gap-3 rounded-xl border bg-surface p-3"><button type="button" onClick={() => onFly(h)} className="min-w-0 flex-1 text-left"><b className="block truncate">{h.name}</b><span className="block truncate text-[13px] text-muted">{describe(h)}</span></button>{saved[h.source_id] ? <span className="text-[13px] font-semibold text-good">{t("Listede", "Saved")}</span> : <Button size="sm" variant="outline" onClick={() => onKeep(k, h)}><Plus />{k === "hotel" ? t("Otellere", "Hotels") : t("Kaydet", "Save")}</Button>}<a href={directionsUrl(h)} target="_blank" rel="noreferrer" aria-label={t(`${h.name} için yol tarifi`, `Directions to ${h.name}`)} className="grid size-9 shrink-0 place-items-center rounded-full text-primary hover:bg-raised"><Navigation className="size-4" /></a></li>)}</ul></section>
  ));
}
