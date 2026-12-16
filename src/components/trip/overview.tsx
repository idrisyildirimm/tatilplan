"use client";
import { AlertTriangle, Bell, CheckCircle2, CircleAlert, Info, MapPin, Megaphone, Share2, Vote } from "lucide-react";
import Link from "next/link";
import { useTable } from "@/lib/data";
import { days, fmt, fmtRange, hm, nights, zonedNow } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { notificationText } from "@/lib/labels";
import { useMe } from "@/lib/me";
import type { ReadyItem } from "@/lib/readiness";
import { useTrip } from "@/lib/trip";
import { useActivities, useHotels, useReadiness } from "@/lib/trip-data";
import type { Announcement, Notification } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Countdown } from "../countdown";
import { Cover, PhotoCredit, Stamp } from "../cover";
import { DayRibbon } from "../day-ribbon";
import { PollCard, pollOpen, usePolls } from "../polls";
import { Button } from "../ui/button";
import { Badge, People } from "../ui/misc";
import { useWeather, WeatherIcon, WeatherCard } from "../weather";
import { useOfflineDocs } from "./documents";
import { BudgetBar } from "./finance";
import { TripLink } from "./link";
import { PayBoard, payLabel, payTone } from "./pay-board";
import { TripMode } from "./trip-mode";
import { HomeDashboard } from "../home/dashboard";

export function ReadyList({ items, max = 20 }: { items: ReadyItem[]; max?: number }) {
  const { l, t } = useI18n(), I = { bad: CircleAlert, warn: AlertTriangle, info: Info };
  if (!items.length) return <p className="flex items-center gap-2 text-good"><CheckCircle2 className="size-5" />{t("Her şey hazır görünüyor", "Everything looks ready")}</p>;
  return <ul className="grid gap-0.5">{items.slice(0, max).map((i) => { const Icon = I[i.level]; return <li key={i.id}><TripLink to={i.section} className="-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-2 text-[15px] hover:bg-raised"><Icon aria-hidden className={cn("mt-0.5 size-4.5 shrink-0", { bad: "text-bad", warn: "text-warn", info: "text-primary" }[i.level])} />{i[l]}</TripLink></li>; })}</ul>;
}
const H = ({ title, to, link }: { title: string; to?: string; link?: string }) => <div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-xl">{title}</h2>{link && <TripLink to={to} className="shrink-0 text-sm font-semibold text-primary">{link}</TripLink>}</div>;

/** The trip's front page. Also the app's home screen for the nearest trip. Turns into trip mode while travelling. */
export function TripHome({ home }: { home?: boolean }) {
  const { trip, phase, chosen, people, center, group, travelerAvatar } = useTrip(), g = useTrip(), { uid } = useMe(), { t, l, money } = useI18n(), f = useFinance(), ready = useReadiness(f), { activities } = useActivities(), hotels = useHotels().rows, polls = usePolls({ trip_id: trip.id }).rows.filter(pollOpen), today = zonedNow(trip.timezone);
  const { rows: ann } = useTable<Announcement>("announcements", { group_id: trip.group_id }, { order: "created_at", desc: true, limit: 3 }), { rows: notes } = useTable<Notification>("notifications", { user_id: uid }, { order: "created_at", desc: true, limit: 4 });
  const { data: w } = useWeather(center, trip.start_date, trip.end_date);
  useOfflineDocs();
  const next = activities.filter((a) => a.day > today.day || (a.day === today.day && (a.end_time ?? a.start_time ?? "99") >= today.time)).slice(0, 5), due = f.payments.filter((p) => p.state !== "paid").slice(0, 4), paidN = f.payments.filter((p) => p.state === "paid").length;
  const info = Object.fromEntries(days(trip.start_date, trip.end_date).map((d) => { const x = w?.days.find((y) => y.day === d); return [d, { activities: activities.filter((a) => a.day === d).length, weather: x && x.max !== null ? <span className="flex items-center gap-0.5"><WeatherIcon code={x.code} className="size-3.5" />{Math.round(x.max)}°</span> : undefined }]; })), covered = (d: string) => hotels.some((h) => h.status === "booked" && h.check_in && h.check_out && h.check_in <= d && d < h.check_out);
  const waiting = polls.filter((p) => !p.poll_votes.some((v) => v.user_id === uid));
  if (!home && phase === "upcoming") return <HomeDashboard page />;
  return (
    <>
      {phase === "active" ? <TripMode f={f} /> : (
        <section aria-label={trip.name}><Cover src={trip.cover_url} className="sheen flex min-h-[27rem] flex-col justify-end rounded-photo text-white shadow-[0_24px_50px_-24px_rgb(11_22_41/.6)] sm:min-h-[32rem]"><Stamp ring={chosen[0]?.city ?? trip.name} top={fmt(trip.start_date, "MMM yyyy", l)} big={t(`${nights(trip.start_date, trip.end_date)} gece`, `${nights(trip.start_date, trip.end_date)} nts`)} className="absolute right-3 top-3 z-[2] size-20 opacity-90 sm:right-8 sm:top-8 sm:size-28" /><div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#0b1629]/95 via-[#0b1629]/65 to-[#0b1629]/20" />
          <div className="p-5 sm:p-8"><div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5"><div className="min-w-0"><h1 className="text-4xl max-sm:pr-20 sm:text-6xl">{home ? <Link href={`/app/trips/${trip.id}`}>{trip.name}</Link> : trip.name}</h1><p className="mt-2 text-lg opacity-95">{chosen.length > 0 && <>{chosen.map((c) => c.city).join(", ")}<br /></>}{fmtRange(trip.start_date, trip.end_date, l)}, {t(`${nights(trip.start_date, trip.end_date) + 1} gün ${nights(trip.start_date, trip.end_date)} gece`, `${nights(trip.start_date, trip.end_date) + 1} days, ${nights(trip.start_date, trip.end_date)} nights`)}</p><div className="mt-3 flex items-center gap-3 text-sm"><People people={people.map((p) => ({ name: p.name, src: travelerAvatar(p.id) }))} max={6} /><span>{t(`${people.length} kişi`, `${people.length} people`)}{group && `, ${group.name}`}</span></div></div>
            {phase === "upcoming" ? <Countdown day={trip.start_date} zone={trip.timezone} /> : <Badge className="bg-white/20 px-4 py-1.5 text-base text-white">{phase === "past" ? t("Tamamlandı", "Finished") : t("İptal edildi", "Cancelled")}</Badge>}</div>
            <div className="mt-6"><DayRibbon light href={(d) => `/app/trips/${trip.id}/program?day=${d}`} start={trip.start_date} end={trip.end_date} zone={trip.timezone} info={info} covered={covered} /></div></div></Cover>
          {trip.cover_credit && <PhotoCredit text={trip.cover_credit} className="mt-1 flex justify-end px-1" />}</section>
      )}
      {phase === "past" && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-panel bg-primary p-5 text-primary-fg"><p className="font-display text-lg font-semibold">{t("Tatil bitti. Fotoğrafları ekleyin, tatil hikâyeniz hazır.", "The trip is over. Add your photos; your trip story is ready.")}</p><TripLink to="memories" className="inline-flex h-11 items-center rounded-control bg-primary-fg px-4 text-sm font-semibold text-primary">{t("Hikâyeyi ve anıları aç", "Open the story and memories")}</TripLink></div>}
      {trip.description && phase !== "active" && <p className="mt-6 max-w-2xl whitespace-pre-wrap text-lg leading-relaxed">{trip.description}</p>}
      {phase !== "active" && <div className="mt-8"><PayBoard f={f} /></div>}
      <div className="mt-8 grid items-start gap-x-10 gap-y-10 lg:grid-cols-[1.35fr_1fr]">
        <div className="grid gap-10">
          <section className="rounded-panel border bg-surface p-5 sm:p-6"><H title={t("Bütçe", "Budget")} to="finance" link={t("Ayrıntılar", "Details")} /><BudgetBar f={f} />
            {due.length > 0 && <ul className="mt-5 divide-y border-t">{due.map((p) => <li key={p.id}><TripLink to="finance?tab=payments" className="flex items-center gap-3 py-2.5 hover:text-primary"><span className="min-w-0 flex-1"><b className="block truncate font-medium">{p.title}</b><span className="text-[13px] text-muted">{p.due_on ? t(`Son gün ${fmt(p.due_on, "d MMMM", l)}`, `Due ${fmt(p.due_on, "d MMMM", l)}`) : t("Tarih yok", "No date")}</span></span><span className="num font-semibold">{money(p.left, p.currency)}</span><Badge tone={payTone[p.state]}>{payLabel(p.state, t)}</Badge></TripLink></li>)}</ul>}{f.payments.length > 0 && <p className="mt-2 text-[13px] text-muted">{t(`${f.payments.length} ödemenin ${paidN} tanesi tamamlandı`, `${paidN} of ${f.payments.length} payments completed`)}</p>}</section>
          {phase === "upcoming" && <section><H title={t("Yaklaşan aktiviteler", "Coming up")} to="program" link={t("Programı aç", "Open programme")} />{!next.length ? <p className="text-muted">{t("Program henüz boş.", "The programme is still empty.")} <TripLink to="program" className="font-semibold text-primary">{t("İlk aktiviteyi ekle", "Add the first activity")}</TripLink></p> : <ol className="relative ml-1.5 grid gap-4 border-l-2 pl-5">{next.map((a) => <li key={a.id} className="relative"><i aria-hidden className="absolute -left-[1.72rem] top-1.5 size-3 rounded-full border-2 border-accent bg-bg" /><p className="num text-sm text-muted">{fmt(a.day, "d MMM EEEE", l)}{a.start_time && `, ${hm(a.start_time)}`}</p><p className="font-semibold">{a.title}</p>{a.place_name && <p className="flex items-center gap-1 text-sm text-muted"><MapPin className="size-3.5" />{a.place_name}</p>}</li>)}</ol>}</section>}
          {polls.length > 0 && <section><H title={waiting.length ? t(`Oyun bekleniyor (${waiting.length})`, `Waiting for your vote (${waiting.length})`) : t("Süren oylamalar", "Open polls")} to="polls" link={t("Tüm oylamalar", "All polls")} /><div className="grid gap-4">{(waiting.length ? waiting : polls).slice(0, 2).map((p) => <PollCard key={p.id} p={p} g={g} />)}</div></section>}
        </div>
        <div className="grid gap-10">
          {phase === "upcoming" && <section><H title={t("Eksik hazırlıklar", "Still missing")} to="tasks" link={t("Yapılacaklar", "Checklist")} /><ReadyList items={ready} max={6} /></section>}
          {phase !== "past" && <section><H title={t("Hava durumu", "Weather")} /><WeatherCard places={chosen} from={trip.start_date} to={trip.end_date} /></section>}
          <section><div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl">{t("Duyurular", "Announcements")}</h2><Link href={`/app/groups/${trip.group_id}?tab=announcements`} className="text-sm font-semibold text-primary">{t("Tümü", "All")}</Link></div>{!ann.length ? <p className="text-sm text-muted">{t("Henüz duyuru yok.", "No announcements yet.")}</p> : <ul className="grid gap-3">{ann.map((a) => <li key={a.id} className="flex gap-3"><Megaphone className="mt-1 size-4.5 shrink-0 text-accent" /><div><p className="font-semibold">{a.title}</p>{a.body && <p className="line-clamp-2 text-sm text-muted">{a.body}</p>}</div></li>)}</ul>}</section>
          {home && notes.length > 0 && <section><div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl">{t("Son bildirimler", "Latest notifications")}</h2><Link href="/app/notifications" className="text-sm font-semibold text-primary">{t("Tümü", "All")}</Link></div><ul className="grid gap-3">{notes.map((n) => { const x = notificationText(n, l); return <li key={n.id}><Link href={n.link ?? "/app/notifications"} className="flex gap-3 hover:text-primary">{n.type === "poll" ? <Vote className="mt-1 size-4.5 shrink-0 text-primary" /> : <Bell className="mt-1 size-4.5 shrink-0 text-primary" />}<span><b className={cn("block font-medium", !n.read_at && "font-semibold")}>{x.title}</b><span className="text-sm text-muted">{x.body}</span></span></Link></li>; })}</ul></section>}
          {!home && <Button asChild variant="outline"><TripLink to="reports"><Share2 />{t("Programı paylaş ya da indir", "Share or export the plan")}</TripLink></Button>}
        </div>
      </div>
    </>
  );
}
