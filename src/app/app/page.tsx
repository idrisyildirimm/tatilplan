"use client";
import { CalendarHeart, Check, Compass, MapPinned, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { greeting, HomeDashboard } from "@/components/home/dashboard";
import { TripCard } from "@/components/trip/card";
import { TripHome } from "@/components/trip/overview";
import { Button } from "@/components/ui/button";
import { Loading } from "@/components/ui/misc";
import { useTable } from "@/lib/data";
import { phase } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useGroups, useMe, useTrips } from "@/lib/me";
import { useTick } from "@/lib/tick";
import { TripProvider } from "@/lib/trip";
import type { Destination } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function Home() {
  const { t } = useI18n(), { profile } = useMe(), { rows, loading } = useTrips(), groups = useGroups(), { rows: dest } = useTable<Destination>("trip_destinations", { status: "chosen" }, { order: "position" });
  useTick(60_000);
  if (loading || groups.loading) return <Loading />;
  const live = rows.filter((x) => ["active", "upcoming"].includes(phase(x))), focus = live.find((x) => phase(x) === "active") ?? live[0], rest = live.filter((x) => x !== focus), past = rows.filter((x) => phase(x) === "past").reverse();
  const card = (x: (typeof rows)[number], compact?: boolean) => <TripCard x={x} compact={compact} group={groups.rows.find((g) => g.id === x.group_id)?.name} cities={dest.filter((d) => d.trip_id === x.id).map((d) => d.city)} />;
  return (
    <>
      {focus ? <TripProvider key={focus.id} id={focus.id} loading={<Loading />} missing={null}>{phase(focus) === "active" ? <TripHome home /> : <HomeDashboard />}</TripProvider> : <Welcome name={profile?.full_name.split(" ")[0]} group={groups.rows[0]?.id} />}
      {rest.length > 0 && <section aria-labelledby="other-title" className="mt-10">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 id="other-title" className="text-lg">{t("Diğer planlar", "Other plans")}</h2><Link href="/app/trips" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">{t("Tüm tatiller", "All trips")}</Link></div>
        <ul className="scroll-x -mx-4 flex snap-x snap-mandatory gap-3 px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:px-0 lg:grid-cols-3">{rest.slice(0, 6).map((x) => <li key={x.id} className="w-[82%] shrink-0 snap-start sm:w-auto">{card(x, true)}</li>)}</ul>
      </section>}
      {past.length > 0 && <section aria-labelledby="past-title" className="mt-10">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 id="past-title" className="text-lg">{t("Geçmiş tatiller", "Past trips")}</h2><Link href="/app/archive" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">{t("Arşivi aç", "Open archive")}</Link></div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{past.slice(0, 3).map((x) => <li key={x.id}>{card(x, true)}</li>)}</ul>
      </section>}
    </>
  );
}

/** First visit, or no trip ahead: say hello, then the three steps that lead to a trip, ticking off what is done. */
function Welcome({ name, group }: { name?: string; group?: string }) {
  const { t } = useI18n(), [hour] = useState(() => new Date().getHours());
  const steps = [
    { done: !!group, icon: Users, title: t("Grubunu kur", "Create your group"), body: t("Arkadaşlarını bağlantıyla davet et.", "Invite friends with a link."), href: "/app/groups?new=1", cta: t("Grup kur", "Create a group") },
    { done: false, icon: CalendarHeart, title: t("Ortak tarihi bul", "Find dates that suit everyone"), body: t("Herkes uygun günlerini işaretlesin.", "Everyone marks the days that work."), href: group ? `/app/groups/${group}?tab=dates` : "/app/groups?new=1", cta: t("Tarih bul", "Find dates") },
    { done: false, icon: MapPinned, title: t("Tatili planla", "Plan the trip"), body: t("Şehir, otel, program ve bütçe tek yerde.", "City, hotel, plan and budget in one place."), href: group ? "/app/trips/new" : "/app/groups?new=1", cta: t("Tatil planla", "Plan a trip") },
  ];
  const now = steps.findIndex((s) => !s.done);
  return (
    <div className="grid gap-6">
      <section className="relative overflow-hidden rounded-photo bg-[#0b1d3d] p-6 text-white shadow-[0_24px_50px_-24px_rgb(11_22_41/.6)] sm:p-10">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <i className="aurora absolute -left-1/4 -top-1/2 h-[90%] w-[80%] rounded-full bg-[#0e8f9a]/55 blur-3xl" />
          <i className="aurora aurora-2 absolute -right-1/4 -top-1/3 h-[80%] w-[70%] rounded-full bg-[#b81d65]/45 blur-3xl" />
          <i className="aurora aurora-3 absolute -bottom-1/3 left-1/4 h-[70%] w-[60%] rounded-full bg-[#f0b429]/35 blur-3xl" />
        </div>
        <div className="relative max-w-xl">
          <Compass aria-hidden className="mb-4 size-9 opacity-90" />
          <h1 className="text-[30px] leading-tight sm:text-5xl">{greeting(hour, t)}{name ? `, ${name}` : ""}</h1>
          <p className="mt-3 text-lg opacity-95">{group ? t("Sırada bir tatil yok. Yenisini birlikte planlayalım.", "No trip coming up. Let's plan the next one together.") : t("Tatili arkadaşlarınla birlikte planlamak üç adım.", "Planning a trip with friends takes three steps.")}</p>
          <div className="mt-6 flex flex-wrap gap-2"><Button asChild size="lg" variant="accent"><Link href={steps[now].href}>{steps[now].cta}</Link></Button>{group && <Button asChild size="lg" variant="glass"><Link href={steps[1].href}>{steps[1].cta}</Link></Button>}</div>
        </div>
      </section>
      <ol className="grid gap-3 sm:grid-cols-3">{steps.map((s, i) => (
        <li key={s.title}><Link href={s.href} className={cn("flex h-full items-start gap-3 rounded-panel border bg-surface p-4 transition-colors hover:bg-raised", i === now && "border-primary ring-1 ring-primary")}>
          <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-full font-bold", s.done ? "bg-good text-bg" : i === now ? "bg-primary text-primary-fg" : "bg-raised text-muted")}>{s.done ? <Check className="size-5" /> : i + 1}</span>
          <span><b className="flex items-center gap-1.5"><s.icon aria-hidden className="size-4 text-muted" />{s.title}</b><span className="mt-0.5 block text-[15px] text-muted">{s.done ? t("Tamam", "Done") : s.body}</span></span>
        </Link></li>
      ))}</ol>
    </div>
  );
}
