"use client";
import { createElement } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun } from "lucide-react";
import { useApi } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";

export interface Weather { kind: "forecast" | "history" | "measured"; year?: number; current?: { temperature_2m: number; weather_code: number }; days: { day: string; code: number; max: number | null; min: number | null; rain: number | null }[] }
const pick = (c: number) => (c === 0 ? Sun : c <= 2 ? CloudSun : c === 3 ? Cloud : c <= 48 ? CloudFog : c <= 57 ? CloudDrizzle : c <= 67 || (c >= 80 && c <= 82) ? CloudRain : c <= 77 || c === 85 || c === 86 ? CloudSnow : CloudLightning);
const word = (c: number, t: (a: string, b: string) => string) => (c === 0 ? t("Açık", "Clear") : c <= 2 ? t("Parçalı bulutlu", "Partly cloudy") : c === 3 ? t("Bulutlu", "Cloudy") : c <= 48 ? t("Sisli", "Fog") : c <= 57 ? t("Çiseleme", "Drizzle") : c <= 67 || (c >= 80 && c <= 82) ? t("Yağmurlu", "Rain") : c <= 77 || c === 85 || c === 86 ? t("Karlı", "Snow") : t("Fırtına", "Storm"));
export const WeatherIcon = ({ code, className }: { code: number; className?: string }) => createElement(pick(code), { className, "aria-hidden": true });
export const useWeather = (at: { lat: number | null; lng: number | null } | undefined, from: string, to: string) =>
  useApi<Weather>(at && at.lat !== null && at.lng !== null ? `/api/weather?lat=${at.lat}&lng=${at.lng}&from=${from}&to=${to}` : null);

export function WeatherList({ at, from, to, city, limit = 5 }: { at: { lat: number | null; lng: number | null } | undefined; from: string; to: string; city?: string; limit?: number }) {
  const { t, l } = useI18n(), { data, error, loading } = useWeather(at, from, to);
  if (!at) return <p className="text-sm text-muted">{t("Hava durumu için tatile konumu bilinen bir şehir ekle.", "Add a destination with a known location to see the weather.")}</p>;
  if (loading) return <p className="text-sm text-muted">{t("Hava durumu alınıyor", "Loading the weather")}</p>;
  if (error || !data) return <p className="text-sm text-muted">{t("Hava durumu şu anda alınamadı.", "The weather is unavailable right now.")}</p>;
  return (
    <div>
      {data.current && <p className="mb-3 flex items-center gap-3"><WeatherIcon code={data.current.weather_code} className="size-9 text-primary" /><span className="font-display text-3xl font-bold">{Math.round(data.current.temperature_2m)}°</span><span className="text-muted">{city}<br />{word(data.current.weather_code, t)}</span></p>}
      <ul className="grid gap-2">{data.days.slice(0, limit).map((d) => <li key={d.day} className="flex items-center gap-3 text-sm"><span className="w-20 text-muted">{fmt(d.day, "EEE d MMM", l)}</span><WeatherIcon code={d.code} className="size-5 text-primary" /><span className="flex-1 truncate">{word(d.code, t)}{d.rain !== null && d.rain >= 30 && <span className="text-muted">, %{d.rain}</span>}</span><span className="num font-semibold">{d.max !== null ? Math.round(d.max) : "-"}°<span className="ml-1.5 font-normal text-muted">{d.min !== null ? Math.round(d.min) : "-"}°</span></span></li>)}</ul>
      <p className="mt-3 text-[13px] text-muted">{data.kind === "history" ? t(`Tahmin tatilden 15 gün önce başlar. Bunlar ${data.year} yılında aynı günlerde ölçülen değerler.`, `The forecast starts 15 days ahead. These values were measured on the same days in ${data.year}.`) : t("Kaynak: Open-Meteo", "Source: Open-Meteo")}</p>
    </div>
  );
}
