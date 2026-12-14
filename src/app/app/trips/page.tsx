"use client";
import { Compass, Globe2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { TripCard } from "@/components/trip/card";
import { Button } from "@/components/ui/button";
import { Empty, Loading, Segmented } from "@/components/ui/misc";
import { useTable } from "@/lib/data";
import { phase } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useGroups, useTrips } from "@/lib/me";
import { useTick } from "@/lib/tick";
import type { Destination } from "@/lib/types";

export default function Trips() {
  const { t } = useI18n(), { rows, loading } = useTrips(), groups = useGroups().rows, [tab, setTab] = useState<"next" | "past" | "cancelled">("next"), [group, setGroup] = useState("");
  const { rows: dest } = useTable<Destination>("trip_destinations", { status: "chosen" }, { order: "position" });
  useTick(60_000);
  const mine = rows.filter((x) => !group || x.group_id === group), set = { next: mine.filter((x) => ["upcoming", "active"].includes(phase(x))), past: mine.filter((x) => phase(x) === "past").reverse(), cancelled: mine.filter((x) => phase(x) === "cancelled") };
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><h1>{t("Tatiller", "Trips")}</h1><div className="flex gap-2"><Button asChild variant="outline"><Link href="/app/archive"><Globe2 />{t("Arşiv ve harita", "Archive and map")}</Link></Button>{groups.length > 0 && <Button asChild><Link href="/app/trips/new">{t("Yeni tatil", "New trip")}</Link></Button>}</div></div>
      <div className="mb-5 flex flex-wrap gap-3"><Segmented label={t("Tatilleri filtrele", "Filter trips")} value={tab} onChange={setTab} items={[{ value: "next", label: t(`Gelecek (${set.next.length})`, `Upcoming (${set.next.length})`) }, { value: "past", label: t(`Geçmiş (${set.past.length})`, `Past (${set.past.length})`) }, ...(set.cancelled.length ? [{ value: "cancelled" as const, label: t("İptal", "Cancelled") }] : [])]} />
        {groups.length > 1 && <Segmented label={t("Gruba göre", "By group")} value={group} onChange={setGroup} items={[{ value: "", label: t("Tüm gruplar", "All groups") }, ...groups.map((g) => ({ value: g.id, label: g.name }))]} />}</div>
      {loading ? <Loading /> : !set[tab].length ? <Empty icon={Compass} title={tab === "next" ? t("Planlanmış tatil yok", "No trips planned") : t("Burada henüz bir şey yok", "Nothing here yet")} body={groups.length ? undefined : t("Önce arkadaşlarınla bir grup kur.", "Start by creating a group with your friends.")}><Button asChild><Link href={groups.length ? "/app/trips/new" : "/app/groups"}>{groups.length ? t("Tatil oluştur", "Create a trip") : t("Grup kur", "Create a group")}</Link></Button></Empty>
        : <ul className="grid gap-5 sm:grid-cols-2">{set[tab].map((x, i) => <li key={x.id} className={i === 0 && tab === "next" ? "sm:col-span-2" : ""}><TripCard x={x} group={groups.find((g) => g.id === x.group_id)?.name} cities={dest.filter((d) => d.trip_id === x.id).map((d) => d.city)} big={i === 0 && tab === "next"} /></li>)}</ul>}
    </>
  );
}
