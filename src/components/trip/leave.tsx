"use client";
import { Car, Footprints, LocateFixed, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useApi } from "@/lib/data";
import { mins, msUntil } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import type { Activity } from "@/lib/types";
import { cn } from "@/lib/utils";

type Pt = { lat: number; lng: number; label: string };
type Route = { distance: number; duration: number };
const clock = (m: number) => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };

/**
 * How long it takes to reach the next plan on foot and by car, and when to set off.
 * Starts from the place you are expected to be (the plan before it, else the hotel); one tap switches to your real position.
 * Times are road routes from OpenStreetMap without live traffic, so a margin is added.
 */
export function Leave({ next, from, timezone }: { next: Activity; from: Pt | null; timezone: string }) {
  const { t } = useI18n(), [me, setMe] = useState<Pt | null>(null), [asking, setAsking] = useState(false);
  // use the phone's position without asking when permission was already given
  useEffect(() => {
    let live = true;
    navigator.permissions?.query({ name: "geolocation" as PermissionName }).then((p) => { if (live && p.state === "granted") locate(); }, () => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount
  }, []);
  function locate() {
    if (!navigator.geolocation) return;
    setAsking(true);
    navigator.geolocation.getCurrentPosition((p) => { setMe({ lat: p.coords.latitude, lng: p.coords.longitude, label: t("Bulunduğun yer", "Where you are") }); setAsking(false); }, () => setAsking(false), { enableHighAccuracy: false, maximumAge: 120_000, timeout: 15_000 });
  }
  const o = me ?? from, far = o && next.lat != null && next.lng != null ? Math.hypot((o.lat - next.lat) * 111, (o.lng - next.lng) * 111 * Math.cos((o.lat * Math.PI) / 180)) : 0;
  const pts = o && next.lat != null && next.lng != null && far < 400 ? `${o.lng.toFixed(5)},${o.lat.toFixed(5)};${next.lng.toFixed(5)},${next.lat.toFixed(5)}` : null;
  const foot = useApi<Route>(pts && far < 15 ? `/api/route-plan?points=${pts}&mode=foot` : null), car = useApi<Route>(pts ? `/api/route-plan?points=${pts}&mode=car` : null);
  if (next.lat == null || next.lng == null) return null;
  if (!o) return <button onClick={locate} className="mt-4 flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm backdrop-blur">{asking ? <Timer className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}{t("Ne zaman çıkmalıyım? Konumumu kullan", "When should I leave? Use my location")}</button>;
  if (far < 0.08) return <p className="mt-4 w-fit rounded-full bg-white/15 px-3 py-1.5 text-sm backdrop-blur">{t("Zaten oradasın ya da çok yakınsın.", "You are already there or very close.")}</p>;
  const walk = foot.data ? Math.ceil(foot.data.duration / 60) : null, drive = car.data ? Math.ceil(car.data.duration / 60) : null;
  // walk when it is under about 25 minutes, otherwise drive; a car needs extra time to park
  const pick: "foot" | "car" | null = walk != null && (walk <= 25 || drive == null) ? "foot" : drive != null ? "car" : null;
  const need = pick === "foot" ? walk! + 5 : pick === "car" ? Math.ceil(drive! * 1.2) + 10 : null;
  const left = need != null ? Math.round(msUntil(next.day, next.start_time!, timezone) / 60000) - need : null;
  const at = need != null ? clock(mins(next.start_time!) - need) : "";
  return (
    <div className="mt-4 max-w-md rounded-2xl bg-black/25 p-3 text-sm backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {walk != null && <span className={cn("flex items-center gap-1.5", pick === "foot" && "font-semibold")}><Footprints className="size-4" />{t(`Yürüyerek ${walk} dk`, `${walk} min walk`)}</span>}
        {drive != null && <span className={cn("flex items-center gap-1.5", pick === "car" && "font-semibold")}><Car className="size-4" />{t(`Arabayla ${drive} dk`, `${drive} min drive`)}</span>}
        {(foot.loading || car.loading) && <span className="opacity-80">{t("Yol süresi hesaplanıyor", "Working out travel time")}</span>}
        {!foot.loading && !car.loading && walk == null && drive == null && <span className="opacity-80">{t("Yol süresi bulunamadı.", "No travel time found.")}</span>}
      </div>
      {left != null && <p className="mt-1.5 text-base font-semibold">{left > 0 ? t(`En geç ${at}'te yola çık`, `Leave by ${at}`) : left > -15 ? t("Şimdi yola çıkmalısın", "Time to leave now") : t("Geç kalıyorsun, gruba haber ver", "You are running late. Let the group know")}{left > 0 && left < 600 && <span className="font-normal opacity-85"> {t(`(${left} dakika var)`, `(in ${left} min)`)}</span>}</p>}
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] opacity-85">{t("Çıkış noktası", "From")}: {o.label}{!me && <button onClick={locate} className="inline-flex items-center gap-1 font-semibold underline underline-offset-2">{asking ? <Timer className="size-3.5 animate-spin" /> : <LocateFixed className="size-3.5" />}{t("Konumumu kullan", "Use my location")}</button>}</p>
      <p className="mt-0.5 text-[12px] opacity-70">{t("OpenStreetMap yol süresi; trafik dahil değil, payı eklendi.", "OpenStreetMap route time without live traffic; a margin is added.")}</p>
    </div>
  );
}
