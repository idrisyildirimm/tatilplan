"use client";
import { createElement, useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Sun, Thermometer, Umbrella, Wind } from "lucide-react";
import { useApi } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface Weather { kind: "forecast" | "history" | "measured"; year?: number; current?: { temperature_2m: number; weather_code: number }; days: { day: string; code: number; max: number | null; min: number | null; rain: number | null }[] }
const pick = (c: number) => (c === 0 ? Sun : c <= 2 ? CloudSun : c === 3 ? Cloud : c <= 48 ? CloudFog : c <= 57 ? CloudDrizzle : c <= 67 || (c >= 80 && c <= 82) ? CloudRain : c <= 77 || c === 85 || c === 86 ? CloudSnow : CloudLightning);
export const word = (c: number, t: (a: string, b: string) => string) => (c === 0 ? t("Açık", "Clear") : c <= 2 ? t("Parçalı bulutlu", "Partly cloudy") : c === 3 ? t("Bulutlu", "Cloudy") : c <= 48 ? t("Sisli", "Fog") : c <= 57 ? t("Çiseleme", "Drizzle") : c <= 67 || (c >= 80 && c <= 82) ? t("Yağmurlu", "Rain") : c <= 77 || c === 85 || c === 86 ? t("Karlı", "Snow") : t("Fırtına", "Storm"));
export const WeatherIcon = ({ code, className }: { code: number; className?: string }) => createElement(pick(code), { className, "aria-hidden": true });
export const useWeather = (at: { lat: number | null; lng: number | null } | undefined, from: string, to: string) =>
  useApi<Weather>(at && at.lat !== null && at.lng !== null ? `/api/weather?lat=${at.lat}&lng=${at.lng}&from=${from}&to=${to}` : null);

interface Now { temp: number; feels: number; humidity: number; wind: number; code: number; day: boolean; max: number | null; min: number | null; rain: number | null; at: string }
type Place = { id: string; city: string; lat: number | null; lng: number | null; arrive_on?: string | null; leave_on?: string | null };

/** Sky behind the current conditions. Deep enough for white text everywhere. */
const sky = (c: number, day: boolean) => !day ? "from-[#0f1f45] via-[#1d2b5c] to-[#3b2f6e]" : c === 0 ? "from-[#1859b8] via-[#2f74cc] to-[#d9772f]" : c <= 2 ? "from-[#1d5fae] via-[#2f78c0] to-[#5a8fc4]" : c <= 48 ? "from-[#3e4f69] via-[#55677f] to-[#6a7a90]" : c <= 67 || (c >= 80 && c <= 82) ? "from-[#173761] via-[#1f4f78] to-[#24697f]" : c <= 77 || c === 85 || c === 86 ? "from-[#2f5c94] via-[#4673a8] to-[#5d86b4]" : "from-[#261d48] via-[#3b2d68] to-[#563c86]";
/** Icon colour by weather, so the list reads at a glance. */
export const tint = (c: number) => c === 0 ? "text-amber-500" : c <= 2 ? "text-amber-400" : c <= 48 ? "text-slate-400" : c <= 57 ? "text-sky-400" : c <= 67 || (c >= 80 && c <= 82) ? "text-sky-500" : c <= 77 || c === 85 || c === 86 ? "text-cyan-300" : "text-violet-500";

/** Live conditions at the chosen city, refreshed every 10 minutes, and the forecast for the days spent there. */
export function WeatherCard({ places, from, to }: { places: Place[]; from: string; to: string }) {
  const { t, l } = useI18n(), list = places.filter((p) => p.lat !== null && p.lng !== null), [sel, setSel] = useState(0), p = list[Math.min(sel, list.length - 1)];
  const [slot, setSlot] = useState(() => Math.floor(Date.now() / 600_000));
  useEffect(() => { const h = setInterval(() => setSlot(Math.floor(Date.now() / 600_000)), 60_000); return () => clearInterval(h); }, []);
  const now = useApi<Now>(p ? `/api/weather?now=1&lat=${p.lat}&lng=${p.lng}&slot=${slot}` : null).data;
  const { data, error, loading } = useWeather(p, p?.arrive_on ?? from, p?.leave_on ?? to);
  if (!p) return <p className="text-sm text-muted">{t("Hava durumu için tatile konumu bilinen bir şehir ekle.", "Add a destination with a known location to see the weather.")}</p>;
  const temps = (data?.days ?? []).flatMap((d) => [d.min, d.max]).filter((x): x is number => x !== null), lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(1, hi - lo);
  return (
    <div className="overflow-hidden rounded-panel border bg-surface">
      <div className={cn("relative bg-linear-to-br p-5 text-white", now ? sky(now.code, now.day) : "from-[#1d5fae] to-[#2f78c0]")}>
        {list.length > 1 && <div role="group" aria-label={t("Şehir seç", "Choose a city")} className="mb-4 flex flex-wrap gap-1.5">{list.map((x, i) => <button key={x.id} type="button" aria-pressed={x === p} onClick={() => setSel(i)} className={cn("rounded-full px-3 py-1 text-sm font-semibold transition-colors", x === p ? "bg-white text-[#12213a]" : "bg-white/15 hover:bg-white/25")}>{x.city}</button>)}</div>}
        {!now ? <p className="py-6 text-white/85">{t("Anlık hava durumu alınıyor", "Loading the live weather")}</p> : <>
          <div className="flex items-center gap-4"><WeatherIcon code={now.code} className={cn("size-16 shrink-0 drop-shadow", now.day && now.code === 0 ? "text-amber-300" : "text-white")} />
            <div className="min-w-0"><p className="font-display text-5xl font-bold leading-none [text-shadow:0_1px_8px_rgb(0_0_0/0.25)]">{Math.round(now.temp)}°</p><p className="mt-1 font-semibold">{word(now.code, t)}, {p.city}</p><p className="text-sm text-white/85">{t(`Şu an, hissedilen ${Math.round(now.feels)}°`, `Now, feels like ${Math.round(now.feels)}°`)}</p></div></div>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">{[
            [Thermometer, t("Bugün", "Today"), now.max !== null && now.min !== null ? `${Math.round(now.max)}° / ${Math.round(now.min)}°` : "–"],
            [Umbrella, t("Yağış", "Rain"), now.rain !== null ? `%${now.rain}` : "–"],
            [Droplets, t("Nem", "Humidity"), `%${Math.round(now.humidity)}`],
            [Wind, t("Rüzgâr", "Wind"), `${Math.round(now.wind)} km/sa`],
          ].map(([I, k, v]) => <div key={k as string} className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2">{createElement(I as typeof Wind, { className: "size-4 shrink-0 opacity-90", "aria-hidden": true })}<dt className="sr-only">{k as string}</dt><dd><span className="block text-[12px] text-white/80" aria-hidden>{k as string}</span><b className="num">{v as string}</b></dd></div>)}</dl></>}
      </div>
      <div className="p-4">
        {loading ? <p className="text-sm text-muted">{t("Tatil günlerinin hava durumu alınıyor", "Loading the weather for the trip days")}</p> : error || !data ? <p className="text-sm text-muted">{t("Tatil günlerinin hava durumu şu anda alınamadı.", "The weather for the trip days is unavailable right now.")}</p> : <>
          <ul className="grid gap-2.5">{data.days.slice(0, 7).map((d) => <li key={d.day} className="flex items-center gap-3 text-sm"><span className="w-20 shrink-0 text-muted">{fmt(d.day, "EEE d MMM", l)}</span><WeatherIcon code={d.code} className={cn("size-5 shrink-0", tint(d.code))} /><span className="min-w-0 flex-1 truncate">{word(d.code, t)}{d.rain !== null && d.rain >= 30 && <span className="text-sky-700 dark:text-sky-300">, %{d.rain}</span>}</span>
            {d.min !== null && d.max !== null && <span className="flex shrink-0 items-center gap-2"><span className="num w-7 text-right text-muted">{Math.round(d.min)}°</span><span aria-hidden className="relative hidden h-1.5 w-16 rounded-full bg-raised sm:block"><span className="absolute inset-y-0 rounded-full bg-linear-to-r from-sky-400 via-amber-300 to-orange-500" style={{ left: `${((d.min - lo) / span) * 100}%`, right: `${100 - ((d.max - lo) / span) * 100}%` }} /></span><b className="num w-7">{Math.round(d.max)}°</b></span>}</li>)}</ul>
          <p className="mt-3 text-[13px] text-muted">{data.kind === "history" ? t(`Tahmin tatilden 15 gün önce başlar. Liste ${data.year} yılında aynı günlerde ölçülen değerlerdir.`, `The forecast starts 15 days ahead. The list shows values measured on the same days in ${data.year}.`) : t("Kaynak: Open-Meteo. Anlık bilgi 10 dakikada bir yenilenir.", "Source: Open-Meteo. Live data refreshes every 10 minutes.")}</p></>}
      </div>
    </div>
  );
}
