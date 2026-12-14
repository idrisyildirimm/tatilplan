"use client";
import { geoContains, geoNaturalEarth1, geoPath } from "d3-geo";
import { useMemo, useState } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import atlas from "world-atlas/countries-50m.json";
import { useI18n } from "@/lib/i18n";

const all = feature(atlas as unknown as Topology, (atlas as unknown as { objects: { countries: GeometryCollection } }).objects.countries), world = { ...all, features: all.features.filter((f) => f.id !== "010") }; // without Antarctica
const W = 960, HT = 450, proj = geoNaturalEarth1().fitExtent([[8, 8], [W - 8, HT - 8]], world), path = geoPath(proj), shapes = world.features.map((f) => path(f) ?? "");
/** Countries that contain a visited city are filled; every city gets its own dot. */
export function WorldMap({ points }: { points: { id: string; name: string; lat: number; lng: number }[] }) {
  const { t } = useI18n(), [tip, setTip] = useState<string | null>(null);
  const on = useMemo(() => new Set(world.features.flatMap((f, i) => (points.some((p) => geoContains(f, [p.lng, p.lat])) ? [i] : []))), [points]);
  return (
    <figure className="relative"><svg viewBox={`0 0 ${W} ${HT}`} role="img" aria-label={t(`Ziyaret edilen yerler: ${points.map((p) => p.name).join("; ")}`, `Places visited: ${points.map((p) => p.name).join("; ")}`)} className="block w-full">
      {shapes.map((d, i) => <path key={i} d={d} className={on.has(i) ? "fill-primary" : "fill-raised"} stroke="var(--surface)" strokeWidth={0.6} />)}
      {points.map((p) => { const [x, y] = proj([p.lng, p.lat])!; return <g key={p.id} onMouseEnter={() => setTip(p.name)} onMouseLeave={() => setTip(null)} onClick={() => setTip(p.name)}><circle cx={x} cy={y} r={14} fill="transparent" /><circle cx={x} cy={y} r={4.5} className="fill-accent" stroke="var(--surface)" strokeWidth={2} /></g>; })}
    </svg>{tip && <figcaption className="absolute bottom-3 left-3 rounded-lg bg-ink px-3 py-1.5 text-sm text-bg">{tip}</figcaption>}</figure>
  );
}
