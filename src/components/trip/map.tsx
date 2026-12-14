"use client";
import { Car, Footprints, LocateFixed, Map as MapIcon, Navigation, Plane } from "lucide-react";
import { useTheme } from "next-themes";
import * as maplibre from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useApi } from "@/lib/data";
import { days, fmt, haversine, hm, zonedNow } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { PLACE_CATS } from "@/lib/labels";
import { useTrip } from "@/lib/trip";
import { useActivities, useHotels, usePlaces, useTransports } from "@/lib/trip-data";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Empty, SectionHead, Segmented } from "../ui/misc";
import { directionsUrl } from "./link";

maplibre.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
interface Pin { id: string; name: string; sub: string; lat: number; lng: number; kind: string; color: string; n?: number }
const COLORS: Record<string, string> = { hotel: "#b81d65", food: "#9a4d08", sight: "#1d4e9e", airport: "#12213a", activity: "#17724f" };
const kindOf = (c: string) => (["restaurant", "cafe", "nightlife"].includes(c) ? "food" : c === "airport" ? "airport" : "sight");
const dist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

export function TripMap() {
  const { trip, chosen } = useTrip(), { t, l } = useI18n(), { resolvedTheme } = useTheme(), box = useRef<HTMLDivElement>(null), map = useRef<maplibre.Map | null>(null), marks = useRef<maplibre.Marker[]>([]), me = useRef<maplibre.Marker | null>(null);
  const hotels = useHotels().rows, places = usePlaces().rows, trans = useTransports().rows, { activities } = useActivities(), today = zonedNow(trip.timezone).day, [off, setOff] = useState<string[]>([]), [day, setDay] = useState<string>(today >= trip.start_date && today <= trip.end_date ? today : ""), [mode, setMode] = useState<"car" | "foot">("car"), [ready, setReady] = useState(0), [failed, setFailed] = useState(false);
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
    return out.filter((p) => !off.includes(p.kind));
  }, [day, hotels, places, trans, activities, off, l]); // eslint-disable-line react-hooks/exhaustive-deps
  const stops = day ? pins.slice(0, 20) : [], route = useApi<{ distance: number; duration: number; geometry: GeoJSON.Geometry; legs: { distance: number; duration: number }[] }>(stops.length > 1 ? `/api/route-plan?mode=${mode}&points=${stops.map((p) => `${p.lng},${p.lat}`).join(";")}` : null);
  const center = chosen.find((c) => c.lat && c.lng), any = !!center || pins.length > 0;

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
    if (pins.length) { const b = new maplibre.LngLatBounds(); pins.forEach((p) => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 70, maxZoom: 14, duration: 500 }); }
  }, [sig, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    const data = { type: "Feature" as const, properties: {}, geometry: route.data?.geometry ?? { type: "LineString" as const, coordinates: [] } }, src = m.getSource("route") as maplibre.GeoJSONSource | undefined;
    if (src) src.setData(data); else { m.addSource("route", { type: "geojson", data }); m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": resolvedTheme === "dark" ? "#f57bb0" : "#b81d65", "line-width": 5, "line-opacity": 0.85 } }); }
    if (route.data?.geometry.type === "LineString") { const b = new maplibre.LngLatBounds(); route.data.geometry.coordinates.forEach((c) => b.extend(c as [number, number])); stops.forEach((p) => b.extend([p.lng, p.lat])); m.fitBounds(b, { padding: 50, maxZoom: 15, duration: 500 }); }
  }, [route.data, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const locate = () => navigator.geolocation.getCurrentPosition((p) => { const at: [number, number] = [p.coords.longitude, p.coords.latitude], m = map.current; if (!m) return; me.current?.remove(); me.current = new maplibre.Marker({ color: "#f0b429" }).setLngLat(at).addTo(m); m.flyTo({ center: at, zoom: 14 }); }, () => toast.error(t("Konum alınamadı. Tarayıcı iznini kontrol et.", "Could not get your location. Check the browser permission.")));
  const groups = [["hotel", t("Oteller", "Hotels")], ["food", t("Yeme içme", "Food")], ["sight", t("Gezilecek yerler", "Sights")], ["airport", t("Havalimanı ve durak", "Airports and stops")], ["activity", t("Aktiviteler", "Activities")]];
  return (
    <>
      <SectionHead title={t("Harita", "Map")}><select aria-label={t("Gün seç", "Choose a day")} value={day} onChange={(e) => setDay(e.target.value)} className="h-11 rounded-control border bg-surface px-3 text-sm font-medium"><option value="">{t("Bütün tatil", "Whole trip")}</option>{days(trip.start_date, trip.end_date).map((d) => <option key={d} value={d}>{t(`${fmt(d, "d MMMM EEE", l)} rotası`, `Route for ${fmt(d, "EEE d MMMM", l)}`)}</option>)}</select>{day && <Segmented label={t("Ulaşım şekli", "Travel mode")} value={mode} onChange={setMode} items={[{ value: "car", label: <><Car />{t("Araç", "Car")}</> }, { value: "foot", label: <><Footprints />{t("Yürüyüş", "Walk")}</> }]} />}<Button variant="outline" size="icon" aria-label={t("Konumumu göster", "Show my location")} onClick={locate}><LocateFixed /></Button></SectionHead>
      {!day && <div className="scroll-x mb-3 flex gap-2">{groups.map(([k, n]) => <button key={k} aria-pressed={!off.includes(k)} onClick={() => setOff(off.includes(k) ? off.filter((x) => x !== k) : [...off, k])} className={cn("flex h-9 shrink-0 items-center gap-2 rounded-full border bg-surface px-3 text-sm", off.includes(k) && "opacity-50")}><i className="size-3 rounded-full ring-1 ring-white" style={{ background: COLORS[k] }} />{n}</button>)}</div>}
      {!any ? <Empty icon={MapIcon} title={t("Haritada gösterilecek yer yok", "Nothing to show yet")} body={t("Bir şehir ekle ya da otel ve aktivitelerin adresini arayarak seç.", "Add a city, or pick addresses for hotels and activities.")} /> : failed ? <Empty icon={MapIcon} title={t("Bu tarayıcı haritayı gösteremiyor", "This browser cannot show the map")} body={t("Aşağıdaki liste ve yol tarifleri çalışmaya devam eder.", "The list and directions below still work.")} /> : <div ref={box} role="region" aria-label={t("Tatil haritası", "Trip map")} className="h-[min(62dvh,36rem)] overflow-hidden rounded-photo border" />}
      {day && <div className="mt-4">{stops.length < 2 ? <p className="text-sm text-muted">{t("Rota için bu günde konumu olan en az iki durak olmalı.", "A route needs at least two stops with a location on this day.")}</p> : route.loading ? <p className="text-sm text-muted">{t("Rota hesaplanıyor", "Working out the route")}</p> : route.data ? <p className="num font-semibold">{t("Toplam", "Total")} {dist(route.data.distance)}, {Math.round(route.data.duration / 60)} {t("dk", "min")}<span className="font-normal text-muted"> ({t("trafik hariç", "without traffic")})</span></p> : <p className="text-sm text-warn">{t("Yol rotası alınamadı, kuş uçuşu uzaklıklar gösteriliyor.", "No road route available. Straight-line distances are shown.")}</p>}</div>}
      <ol className="mt-4 grid gap-2 md:grid-cols-2">{pins.map((p, i) => { const leg = day && i > 0 ? route.data?.legs[i - 1] : undefined; return <li key={p.id} className="flex items-center gap-3 rounded-xl border bg-surface p-3"><button aria-label={`${p.n ? `${p.n}, ` : ""}${t(`${p.name} haritada göster`, `Show ${p.name} on the map`)}`} onClick={() => { map.current?.flyTo({ center: [p.lng, p.lat], zoom: 15 }); box.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }} className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ background: p.color }}>{p.n ?? (p.kind === "airport" ? <Plane className="size-4" /> : p.kind === "hotel" ? "H" : "")}</button><div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name}</p><p className="num truncate text-[13px] text-muted">{[p.sub, leg ? `${dist(leg.distance)}, ${Math.round(leg.duration / 60)} ${t("dk", "min")}` : day && i > 0 ? dist(haversine(pins[i - 1], p) * 1000) : !day && center ? t(`merkeze ${dist(haversine({ lat: center.lat!, lng: center.lng! }, p) * 1000)}`, `${dist(haversine({ lat: center.lat!, lng: center.lng! }, p) * 1000)} from the centre`) : ""].filter(Boolean).join(", ")}</p></div><Button asChild variant="ghost" size="iconSm"><a href={directionsUrl(p)} target="_blank" rel="noreferrer" aria-label={t(`${p.name} için yol tarifi`, `Directions to ${p.name}`)}><Navigation /></a></Button></li>; })}</ol>
    </>
  );
}
