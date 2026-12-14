"use client";
import { Globe2 } from "lucide-react";
import dynamic from "next/dynamic";
import { TripCard } from "@/components/trip/card";
import { Empty, Loading, Panel, Skeleton } from "@/components/ui/misc";
import { useTable } from "@/lib/data";
import { fmt, nights, phase } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useGroups, useTrips } from "@/lib/me";
import type { Destination, Expense } from "@/lib/types";
import { groupBy } from "@/lib/utils";

const WorldMap = dynamic(() => import("@/components/world-map").then((m) => m.WorldMap), { ssr: false, loading: () => <Skeleton className="aspect-[2/1]" /> });
export default function Archive() {
  const { t, l, money } = useI18n(), { rows, loading } = useTrips(), groups = useGroups().rows, { rows: dest } = useTable<Destination>("trip_destinations", { status: "chosen" }, { order: "position" }), { rows: ex } = useTable<Pick<Expense, "trip_id" | "amount_base">>("expenses", { is_personal: "false" }, { select: "trip_id,amount_base" });
  const past = rows.filter((x) => phase(x) === "past").reverse(), been = dest.filter((d) => past.some((p) => p.id === d.trip_id)), byCountry = Object.entries(groupBy(been, (d) => d.country || "-")).sort((a, b) => b[1].length - a[1].length), years = Object.entries(groupBy(past, (x) => x.start_date.slice(0, 4))).sort((a, b) => b[0].localeCompare(a[0]));
  if (loading) return <Loading />;
  if (!past.length) return <><h1 className="mb-6">{t("Arşiv", "Archive")}</h1><Empty icon={Globe2} title={t("Henüz tamamlanan tatil yok", "No finished trips yet")} body={t("Bir tatil bitince kendiliğinden buraya taşınır.", "Trips move here by themselves once they end.")} /></>;
  const spend = (ids: string[]) => { const m: Record<string, number> = {}; for (const e of ex) { const x = past.find((p) => p.id === e.trip_id); if (x && ids.includes(x.id)) m[x.currency] = (m[x.currency] ?? 0) + Number(e.amount_base); } return Object.entries(m); }, maxDays = Math.max(...years.map(([, xs]) => xs.reduce((s, x) => s + nights(x.start_date, x.end_date) + 1, 0)));
  return (
    <>
      <h1>{t("Arşiv", "Archive")}</h1><p className="mt-2 text-lg text-muted">{t(`${past.length} tatil, ${byCountry.length} ülke, ${new Set(been.map((d) => d.city)).size} şehir`, `${past.length} trips, ${byCountry.length} countries, ${new Set(been.map((d) => d.city)).size} cities`)}</p>
      <section className="my-6 overflow-hidden rounded-photo border bg-surface"><WorldMap points={been.filter((d) => d.lat !== null && d.lng !== null).map((d) => ({ id: d.id, name: `${d.city}, ${d.country}`, lat: d.lat!, lng: d.lng! }))} /></section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel><h2 className="mb-4">{t("Yıllara göre", "By year")}</h2><ul className="grid gap-5">{years.map(([y, xs]) => { const d = xs.reduce((s, x) => s + nights(x.start_date, x.end_date) + 1, 0), sp = spend(xs.map((x) => x.id)); return <li key={y}><div className="flex items-baseline justify-between"><b className="font-display text-xl">{y}</b><span className="text-sm text-muted">{t(`${xs.length} tatil, ${d} gün`, `${xs.length} trips, ${d} days`)}</span></div><div className="my-1.5 h-2.5"><div className="h-full rounded-r bg-primary" style={{ width: `${(d / maxDays) * 100}%` }} /></div><p className="num text-sm text-muted">{sp.length ? `${t("Ortak harcama", "Shared spending")}: ${sp.map(([c, n]) => money(n, c)).join(" + ")}` : t("Harcama kaydı yok", "No expenses recorded")}</p></li>; })}</ul></Panel>
        <Panel><h2 className="mb-4">{t("Ülke ve şehir geçmişi", "Countries and cities")}</h2><ul className="divide-y">{byCountry.map(([c, ds]) => <li key={c} className="py-3 first:pt-0"><b>{c}</b><ul className="mt-1 text-sm text-muted">{ds.map((d) => { const x = past.find((p) => p.id === d.trip_id)!; return <li key={d.id}>{d.city}, {fmt(x.start_date, "MMMM yyyy", l)}</li>; })}</ul></li>)}</ul></Panel>
      </div>
      <h2 className="mb-4 mt-10">{t("Tatiller", "Trips")}</h2><ul className="grid gap-5 sm:grid-cols-2">{past.map((x) => <li key={x.id}><TripCard x={x} group={groups.find((g) => g.id === x.group_id)?.name} cities={dest.filter((d) => d.trip_id === x.id).map((d) => d.city)} /></li>)}</ul>
    </>
  );
}
