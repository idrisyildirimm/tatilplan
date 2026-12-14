"use client";
import { Loader2, MapPin, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { Input } from "./ui/input";

export interface City { city: string; region?: string; country: string; country_code?: string | null; lat: number | null; lng: number | null; timezone?: string }
/** City search; a name the source does not know can still be added by hand. */
export function CitySearch({ onPick, id, label }: { onPick: (c: City) => void; id?: string; label: string }) {
  const { t, l } = useI18n(), [q, setQ] = useState(""), [hits, setHits] = useState<City[] | null>(null), [busy, setBusy] = useState(false), [fail, setFail] = useState(false), turn = useRef(0);
  useEffect(() => {
    const n = ++turn.current;
    if (q.trim().length < 2) return;
    const h = setTimeout(async () => { setBusy(true); try { const r = await api<{ hits: City[] }>(`/api/geo?kind=city&l=${l}&q=${encodeURIComponent(q.trim())}`); if (n === turn.current) { setHits(r.hits); setFail(false); } } catch { if (n === turn.current) { setHits([]); setFail(true); } } setBusy(false); }, 300);
    return () => clearTimeout(h);
  }, [q, l]);
  const pick = (c: City) => { onPick(c); setQ(""); setHits(null); };
  const manual = () => { const [city, ...rest] = q.split(","); pick({ city: city.trim(), country: rest.join(",").trim(), country_code: null, lat: null, lng: null }); };
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-muted" /><Input id={id} aria-label={label} className="pl-10" value={q} autoComplete="off" placeholder={t("Şehir adı yaz: Lefkoşa, Roma, Antalya", "Type a city: Nicosia, Rome, Antalya")} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setHits(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (hits?.[0]) pick(hits[0]); } if (e.key === "Escape") setHits(null); }} />
      {busy && <Loader2 className="absolute right-3.5 top-3.5 size-4 animate-spin text-primary" />}
      {hits && q.trim().length >= 2 && <ul className="absolute inset-x-0 top-12 z-20 max-h-72 overflow-y-auto rounded-xl border bg-surface p-1 shadow-xl">
        {hits.map((c, i) => <li key={i}><button type="button" onClick={() => pick(c)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-raised"><MapPin className="size-4 shrink-0 text-accent" /><span><span className="font-medium">{c.city}</span><span className="text-sm text-muted"> {[c.region, c.country].filter(Boolean).join(", ")}</span></span></button></li>)}
        <li><button type="button" onClick={manual} className="w-full rounded-lg px-2.5 py-2 text-left text-sm text-muted hover:bg-raised">{fail ? t("Arama yanıt vermiyor. ", "Search is not responding. ") : ""}{t(`“${q.trim()}” olarak elle ekle (Şehir, Ülke)`, `Add “${q.trim()}” by hand (City, Country)`)}</button></li>
      </ul>}
    </div>
  );
}
