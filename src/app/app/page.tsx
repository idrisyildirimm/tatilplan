"use client";
import { Compass, Users } from "lucide-react";
import Link from "next/link";
import { TripHome } from "@/components/trip/overview";
import { Button } from "@/components/ui/button";
import { Empty, Loading } from "@/components/ui/misc";
import { useTable } from "@/lib/data";
import { phase } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useGroups, useMe, useTrips } from "@/lib/me";
import { useTick } from "@/lib/tick";
import { TripProvider } from "@/lib/trip";
import type { Destination } from "@/lib/types";
import { TripCard } from "@/components/trip/card";

export default function Home() {
  const { t } = useI18n(), { profile } = useMe(), { rows, loading } = useTrips(), groups = useGroups(), { rows: dest } = useTable<Destination>("trip_destinations", { status: "chosen" }, { order: "position" });
  useTick(60_000);
  if (loading || groups.loading) return <Loading />;
  const live = rows.filter((x) => ["active", "upcoming"].includes(phase(x))), focus = live.find((x) => phase(x) === "active") ?? live[0], rest = live.filter((x) => x !== focus), past = rows.filter((x) => phase(x) === "past").reverse(), name = profile?.full_name.split(" ")[0];
  const card = (x: (typeof rows)[number]) => <li key={x.id}><TripCard x={x} group={groups.rows.find((g) => g.id === x.group_id)?.name} cities={dest.filter((d) => d.trip_id === x.id).map((d) => d.city)} /></li>;
  return (
    <>
      {focus ? <TripProvider key={focus.id} id={focus.id} loading={<Loading />} missing={null}><TripHome home /></TripProvider> : <><h1 className="mb-6">{name ? t(`Merhaba ${name}`, `Hello ${name}`) : t("Merhaba", "Hello")}</h1>{groups.rows.length ? <Empty icon={Compass} title={t("Sırada bir tatil yok", "No trip coming up")} body={t("Yeni bir tatil planla ya da grupla ortak tarih bul.", "Plan a new trip or find dates that suit the group.")}><div className="flex flex-wrap justify-center gap-2"><Button asChild><Link href="/app/trips/new">{t("Tatil planla", "Plan a trip")}</Link></Button><Button asChild variant="outline"><Link href={`/app/groups/${groups.rows[0].id}?tab=dates`}>{t("Ortak tarih bul", "Find common dates")}</Link></Button></div></Empty> : <Empty icon={Users} title={t("Önce grubunu kur", "Start with your group")} body={t("Arkadaşlarını davet et, sonra birlikte planlamaya başlayın.", "Invite your friends, then plan together.")}><Button asChild><Link href="/app/groups?new=1">{t("Grup kur", "Create a group")}</Link></Button></Empty>}</>}
      {rest.length > 0 && <section className="mt-12"><h2 className="mb-4 text-xl">{t("Diğer planlar", "Other plans")}</h2><ul className="grid gap-5 sm:grid-cols-2">{rest.slice(0, 4).map(card)}</ul></section>}
      {past.length > 0 && <section className="mt-12"><div className="mb-4 flex items-baseline justify-between"><h2 className="text-xl">{t("Geçmiş tatiller", "Past trips")}</h2><Link href="/app/archive" className="text-sm font-semibold text-primary">{t("Arşivi aç", "Open archive")}</Link></div><ul className="grid gap-5 sm:grid-cols-2">{past.slice(0, 2).map(card)}</ul></section>}
    </>
  );
}
