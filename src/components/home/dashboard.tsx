"use client";
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronRight, CircleAlert, Megaphone, MessagesSquare, Plus, Settings2, Share2, ShoppingBasket, Vote, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useTable } from "@/lib/data";
import { days, fmt, fmtRange, hm, msUntil, nights, zonedNow } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/me";
import { useTrip } from "@/lib/trip";
import { useActivities, useHotels, useReadiness } from "@/lib/trip-data";
import type { Announcement } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Countdown } from "../countdown";
import { Cover, PhotoCredit } from "../cover";
import { DayRibbon } from "../day-ribbon";
import { pollOpen, usePolls } from "../polls";
import { People } from "../ui/misc";
import { useWeather, WeatherIcon, word } from "../weather";
import { Button } from "../ui/button";
import { ExpenseDialog } from "../trip/expense-dialog";
import { PayBoard } from "../trip/pay-board";
import { TripLink } from "../trip/link";

export const greeting = (h: number, t: (a: string, b: string) => string) => (h < 5 ? t("İyi geceler", "Good night") : h < 12 ? t("Günaydın", "Good morning") : h < 18 ? t("İyi günler", "Good afternoon") : t("İyi akşamlar", "Good evening"));

/** Section label shared by the home blocks: a title, and a quiet link to the full page. */
function Head({ title, to, link, href }: { title: string; to?: string; link?: string; href?: string }) {
  const cls = "inline-flex min-h-11 shrink-0 items-center gap-0.5 text-sm font-semibold text-primary";
  return <div className="mb-2 flex items-center justify-between gap-3"><h2 className="text-lg">{title}</h2>{link && (href ? <Link href={href} className={cls}>{link}<ChevronRight aria-hidden className="size-4" /></Link> : <TripLink to={to} className={cls}>{link}<ChevronRight aria-hidden className="size-4" /></TripLink>)}</div>;
}

/**
 * The home screen before a trip: one hero for the trip, four actions, what needs you, then the numbers at a glance.
 * Order follows what a person opens the app for: how long until we go, what do I have to do, then the details.
 */
export function HomeDashboard({ page }: { page?: boolean }) {
  const { trip, chosen, people, center, group, travelerAvatar } = useTrip(), { uid, profile } = useMe(), { t, l, money } = useI18n();
  const f = useFinance(), ready = useReadiness(f), { activities } = useActivities(), hotels = useHotels().rows, polls = usePolls({ trip_id: trip.id }).rows.filter(pollOpen);
  const { rows: ann } = useTable<Announcement>("announcements", { group_id: trip.group_id }, { order: "created_at", desc: true, limit: 1 });
  const { data: w } = useWeather(center, trip.start_date, trip.end_date), [spend, setSpend] = useState(false), [hour] = useState(() => new Date().getHours());
  const now = zonedNow(trip.timezone), me = people.find((p) => p.user_id === uid), name = profile?.full_name.split(" ")[0];
  const left = Math.max(0, Math.ceil(msUntil(trip.start_date, "00:00", trip.timezone) / 86400_000)), n = nights(trip.start_date, trip.end_date);
  const next = activities.filter((a) => a.day > now.day || (a.day === now.day && (a.start_time ?? "99") >= now.time)).slice(0, 3);
  const info = Object.fromEntries(days(trip.start_date, trip.end_date).map((d) => { const x = w?.days.find((y) => y.day === d); return [d, { activities: activities.filter((a) => a.day === d).length, weather: x && x.max !== null ? <span className="flex items-center gap-0.5"><WeatherIcon code={x.code} className="size-3.5" />{Math.round(x.max)}°</span> : undefined }]; }));
  const covered = (d: string) => hotels.some((h) => h.status === "booked" && h.check_in && h.check_out && h.check_in <= d && d < h.check_out);

  // what needs this person: votes, payments that are theirs or nobody's yet, then the most important gaps
  const todo = [
    ...polls.filter((p) => !p.poll_votes.some((v) => v.user_id === uid)).map((p) => ({ id: `poll${p.id}`, icon: Vote, tone: "text-primary", title: p.question, sub: t("Oyunu bekliyorlar", "Waiting for your vote"), to: "polls" })),
    ...f.payments.filter((p) => p.state !== "paid" && (!p.responsible_id || p.responsible_id === me?.id)).sort((a, b) => (a.due_on ?? "9").localeCompare(b.due_on ?? "9")).map((p) => ({ id: `pay${p.id}`, icon: Wallet, tone: p.state === "overdue" ? "text-bad" : "text-accent", title: `${p.title}, ${money(p.left, p.currency)}`, sub: p.state === "overdue" ? t("Son günü geçti", "Overdue") : p.due_on ? t(`Son gün ${fmt(p.due_on, "d MMMM", l)}${p.responsible_id ? "" : ", kimin ödeyeceği belli değil"}`, `Due ${fmt(p.due_on, "d MMMM", l)}${p.responsible_id ? "" : ", no one assigned"}`) : t("Tarih yok", "No date"), to: "finance?tab=payments" })),
    ...ready.filter((r) => r.level !== "info").map((r) => ({ id: r.id, icon: r.level === "bad" ? CircleAlert : AlertTriangle, tone: r.level === "bad" ? "text-bad" : "text-warn", title: l === "tr" ? r.tr : r.en, sub: t("Hazırlık", "Preparation"), to: r.section })),
  ];
  const budget = Number(trip.budget), free = budget - f.spent - (f.pending ?? 0), first = w?.days[0];
  const actions = [
    { label: t("Program", "Programme"), icon: CalendarDays, c: "#1d4e9e", to: "program" },
    { label: t("Harcama ekle", "Add expense"), icon: Plus, c: "#b81d65", on: () => setSpend(true) },
    { label: t("Sohbet", "Chat"), icon: MessagesSquare, c: "#0e8f9a", to: "chat" },
    { label: t("Alışveriş", "Shopping"), icon: ShoppingBasket, c: "#d9772f", to: "shopping" },
  ];
  const tile = "flex min-h-11 flex-col items-center justify-center gap-1.5 rounded-panel border bg-surface px-1 py-3 text-center text-[13px] font-semibold leading-tight transition-[transform,background-color] duration-150 hover:bg-raised active:scale-[.97]";

  return (
    <div className="grid gap-6">
      {!page && <header>
        <h1 className="text-[28px] leading-tight sm:text-4xl">{greeting(hour, t)}{name ? `, ${name}` : ""}</h1>
        <p className="mt-1 text-muted">{left === 0 ? t(`${trip.name} bugün başlıyor.`, `${trip.name} starts today.`) : t(`${trip.name} için ${left} gün kaldı.`, `${left} days until ${trip.name}.`)}</p>
      </header>}

      <div className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* hero: the trip itself */}
        <section aria-labelledby="hero-title">
          <Cover src={trip.cover_url} className="flex min-h-[23rem] flex-col justify-end overflow-hidden rounded-photo text-white shadow-[0_24px_50px_-24px_rgb(11_22_41/.6)] sm:min-h-[26rem]">
            <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#081226]/95 via-[#0b1629]/55 to-[#0b1629]/5" />
            {/* aurora: slow light over the photo, still when the person prefers less motion */}
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden mix-blend-screen">
              <i className="aurora absolute -left-1/4 -top-1/3 h-[70%] w-[80%] rounded-full bg-[#0e8f9a]/45 blur-3xl" />
              <i className="aurora aurora-2 absolute -right-1/4 top-[-20%] h-[60%] w-[70%] rounded-full bg-[#b81d65]/35 blur-3xl" />
              <i className="aurora aurora-3 absolute bottom-[10%] left-[20%] h-[40%] w-[60%] rounded-full bg-[#f0b429]/25 blur-3xl" />
            </div>
            <div className="p-5 sm:p-7">
              <p className="mb-3 inline-flex rounded-full bg-white/18 px-3 py-1 text-[13px] font-semibold backdrop-blur-md">{trip.status === "confirmed" ? t("Kesinleşti", "Confirmed") : t("Planlanıyor", "Planning")}</p>
              {page ? <h1 id="hero-title" className="text-[34px] leading-[1.05] sm:text-5xl">{trip.name}</h1> : <h2 id="hero-title" className="text-[34px] leading-[1.05] sm:text-5xl"><TripLink className="rounded-md outline-offset-4 hover:underline hover:decoration-2 hover:underline-offset-4">{trip.name}</TripLink></h2>}
              {page && trip.description && <p className="mt-2 line-clamp-3 max-w-xl text-[15px] opacity-95">{trip.description}</p>}
              <p className="mt-2 text-[15px] opacity-95">{chosen.length > 0 && `${chosen.map((c) => c.city).join(", ")}, `}{fmtRange(trip.start_date, trip.end_date, l)}, {t(`${n} gece`, `${n} nights`)}</p>
              <div className="mt-3 flex items-center gap-3 text-sm"><People people={people.map((p) => ({ name: p.name, src: travelerAvatar(p.id) }))} max={5} /><span className="opacity-95">{t(`${people.length} kişi`, `${people.length} people`)}{group && `, ${group.name}`}</span></div>
              <Countdown day={trip.start_date} zone={trip.timezone} className="mt-5 [&_.text-5xl]:text-[44px]" />
              <div className="mt-5"><DayRibbon light href={(d) => `/app/trips/${trip.id}/program?day=${d}`} start={trip.start_date} end={trip.end_date} zone={trip.timezone} info={info} covered={covered} /></div>
            </div>
          </Cover>
          {trip.cover_credit && <PhotoCredit text={trip.cover_credit} className="mt-1 flex justify-end px-1" />}
        </section>

        <div className="grid gap-6">
          <nav aria-label={t("Hızlı işlemler", "Quick actions")} className="grid grid-cols-4 gap-2.5 lg:grid-cols-2">
            {actions.map((a) => {
              const body = <><span aria-hidden className="sticker size-11" style={{ background: `linear-gradient(135deg, ${a.c}, color-mix(in oklab, ${a.c} 70%, #e8573f))`, ["--c" as string]: a.c }}><a.icon className="size-5" /></span>{a.label}</>;
              return a.on ? <button key={a.label} type="button" onClick={a.on} className={tile}>{body}</button> : <TripLink key={a.label} to={a.to} className={tile}>{body}</TripLink>;
            })}
          </nav>

          <section aria-labelledby="todo-title" className="rounded-panel border bg-surface p-4 sm:p-5">
            <div className="mb-1 flex items-center justify-between gap-3"><h2 id="todo-title" className="text-lg">{t("Senden beklenenler", "Waiting on you")}</h2>{todo.length > 0 && <span className="num grid min-w-7 place-items-center rounded-full bg-accent px-2 text-sm font-bold text-accent-fg" aria-label={t(`${todo.length} iş`, `${todo.length} items`)}>{todo.length}</span>}</div>
            {!todo.length ? <p className="flex items-center gap-2 py-3 text-good"><CheckCircle2 aria-hidden className="size-5" />{t("Şimdilik senden beklenen bir şey yok.", "Nothing needs you right now.")}</p> : (
              <ul className="-mx-2">{todo.slice(0, 5).map((x) => (
                <li key={x.id}><TripLink to={x.to} className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-raised active:bg-raised">
                  <x.icon aria-hidden className={cn("size-5 shrink-0", x.tone)} />
                  <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{x.title}</b><span className="block truncate text-[13px] text-muted">{x.sub}</span></span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                </TripLink></li>
              ))}</ul>
            )}
            {todo.length > 5 && <TripLink to="tasks" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-primary">{t(`${todo.length - 5} tane daha`, `${todo.length - 5} more`)}</TripLink>}
          </section>
        </div>
      </div>

      {/* the numbers at a glance */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <TripLink to="finance" className="col-span-1 flex flex-col rounded-panel border bg-surface p-4 transition-colors hover:bg-raised sm:p-5">
          <span className="flex items-center gap-2 text-sm text-muted"><Wallet aria-hidden className="size-4 text-accent" />{t("Bütçe", "Budget")}</span>
          <span className="num mt-2 font-display text-2xl font-bold leading-none sm:text-3xl">{money(f.spent, trip.currency)}</span>
          <span className="mt-1 text-[13px] text-muted">{budget > 0 ? t(`${money(budget, trip.currency)} bütçeden harcanan`, `spent of ${money(budget, trip.currency)}`) : t("harcandı", "spent")}</span>
          {budget > 0 && <span aria-hidden className="mt-3 flex h-2 overflow-hidden rounded-full bg-raised"><i className="bg-primary" style={{ width: `${Math.min(100, (f.spent / budget) * 100)}%` }} /><i className="bg-[repeating-linear-gradient(135deg,var(--primary)_0_3px,transparent_3px_6px)]" style={{ width: `${Math.min(100, ((f.pending ?? 0) / budget) * 100)}%` }} /></span>}
          {budget > 0 && <span className={cn("num mt-2 text-[13px] font-semibold", free < 0 ? "text-bad" : "text-good")}>{free < 0 ? t(`${money(-free, trip.currency)} aşım`, `${money(-free, trip.currency)} over`) : t(`${money(free, trip.currency)} kaldı`, `${money(free, trip.currency)} left`)}</span>}
        </TripLink>

        <section aria-label={t("Hava durumu", "Weather")} className="col-span-1 flex flex-col rounded-panel border bg-surface p-4 sm:p-5">
          <span className="text-sm text-muted">{chosen[0]?.city ?? t("Hava", "Weather")}{first && `, ${fmt(first.day, "d MMM", l)}`}</span>
          {first && first.max !== null ? <>
            <span className="mt-2 flex items-center gap-2"><WeatherIcon code={first.code} className="size-8 text-[#d9772f]" /><span className="num font-display text-2xl font-bold sm:text-3xl">{Math.round(first.max)}°</span><span className="num text-muted">{first.min !== null && `${Math.round(first.min)}°`}</span></span>
            <span className="mt-1 text-[13px] text-muted">{word(first.code, t)}{first.rain !== null && first.rain >= 20 ? t(`, yağış %${first.rain}`, `, rain ${first.rain}%`) : ""}</span>
            <span className="mt-auto pt-2 text-[12px] text-muted">{w?.kind === "history" ? t(`${w.year} yılı aynı gün ölçümü`, `Measured on this day in ${w.year}`) : t("Open-Meteo tahmini", "Open-Meteo forecast")}</span>
          </> : <span className="mt-2 text-[13px] text-muted">{t("Şehir seçilince görünür.", "Shown once a city is chosen.")}</span>}
        </section>

        <section aria-labelledby="next-title" className={cn("col-span-2 rounded-panel border bg-surface p-4 sm:p-5", ann[0] && "lg:row-span-2")}>
          <Head title={t("Sıradaki planlar", "Coming up")} to="program" link={t("Program", "Programme")} />
          {!next.length ? <p className="text-[15px] text-muted">{t("Program henüz boş.", "The programme is still empty.")} <TripLink to="program" className="font-semibold text-primary">{t("İlk planı ekle", "Add the first plan")}</TripLink></p> : (
            <ol className="grid gap-1">{next.map((a) => (
              <li key={a.id}><TripLink to={`program?day=${a.day}`} className="-mx-2 flex min-h-12 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-raised">
                <span className="grid w-12 shrink-0 place-items-center rounded-xl bg-primary/10 py-1 text-primary"><span className="num text-lg font-bold leading-none">{fmt(a.day, "d", l)}</span><span className="text-[11px] font-semibold">{fmt(a.day, "MMM", l)}</span></span>
                <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{a.title}</b><span className="num text-[13px] text-muted">{fmt(a.day, "EEEE", l)}{a.start_time && `, ${hm(a.start_time)}`}{a.place_name && `, ${a.place_name}`}</span></span>
              </TripLink></li>
            ))}</ol>
          )}
        </section>

        {ann[0] && <Link href={`/app/groups/${trip.group_id}?tab=announcements`} className="col-span-2 flex gap-3 rounded-panel border bg-surface p-4 transition-colors hover:bg-raised sm:p-5 lg:order-last">
          <span aria-hidden className="sticker size-10 shrink-0" style={{ background: "#b81d65", ["--c" as string]: "#b81d65" }}><Megaphone className="size-5" /></span>
          <span className="min-w-0"><span className="text-[13px] text-muted">{t("Son duyuru", "Latest announcement")}, {fmt(ann[0].created_at, "d MMM HH:mm", l)}</span><b className="block font-semibold">{ann[0].title}</b>{ann[0].body && <span className="line-clamp-2 text-[15px] text-muted">{ann[0].body}</span>}</span>
        </Link>}
      </div>
      {page && <PayBoard f={f} />}
      {page && <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><TripLink to="reports"><Share2 />{t("Programı paylaş ya da indir", "Share or export the plan")}</TripLink></Button><Button asChild variant="outline"><TripLink to="settings"><Settings2 />{t("Tatil ayarları", "Trip settings")}</TripLink></Button></div>}
      <ExpenseDialog draft={spend ? {} : null} onClose={() => setSpend(false)} />
    </div>
  );
}
