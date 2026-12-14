"use client";
import { Bed, FileText, HeartPulse, ListChecks, Map as MapIcon, Navigation, Phone, Plus } from "lucide-react";
import { useState } from "react";
import { days, fmt, hm, mins, msUntil, zonedNow } from "@/lib/dates";
import type { Finance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { TRANSPORTS } from "@/lib/labels";
import { useTick } from "@/lib/tick";
import { useTrip } from "@/lib/trip";
import { useActivities, useDocs, useHotels, useTransports } from "@/lib/trip-data";
import type { Activity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Cover } from "../cover";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";
import { useWeather, WeatherIcon } from "../weather";
import { ActivityDialog } from "./activity-dialog";
import { DocChip } from "./documents";
import { ExpenseDialog } from "./expense-dialog";
import { directionsUrl, TripLink } from "./link";
import { PayBoard } from "./pay-board";
import { ActivityRow } from "./program";

/** The home screen while the group is travelling: what is now, what is next, and what you need in your hand. */
export function TripMode({ f }: { f: Finance }) {
  const { trip, center, chosen, members, userName, travelerName, travelerAvatar } = useTrip(), { t, l, money } = useI18n();
  useTick(30_000);
  const { activities, who } = useActivities(), hotels = useHotels().rows, trans = useTransports().rows, docs = useDocs().rows, now = zonedNow(trip.timezone), [spend, setSpend] = useState(false), [sos, setSos] = useState(false), [tickets, setTickets] = useState(false), [edit, setEdit] = useState<Partial<Activity> | null>(null);
  const all = days(trip.start_date, trip.end_date), n = all.indexOf(now.day) + 1, todays = activities.filter((a) => a.day === now.day), hotel = hotels.find((h) => h.status === "booked" && h.check_in && h.check_out && h.check_in <= now.day && now.day < h.check_out) ?? hotels.find((h) => h.status === "booked" && h.check_out === now.day), { data: w } = useWeather(center, now.day, now.day);
  const current = todays.find((a) => a.start_time && a.start_time <= now.time && (a.end_time ? (mins(a.end_time) <= mins(a.start_time) ? "24:00" : a.end_time) : "") > now.time), next = activities.find((a) => a.start_time && (a.day > now.day || (a.day === now.day && a.start_time > now.time)));
  const until = next ? msUntil(next.day, next.start_time!, trip.timezone) : 0, span = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? t(`${d} gün ${h} saat`, `${d} d ${h} h`) : h ? t(`${h} saat ${m % 60} dakika`, `${h} h ${m % 60} min`) : t(`${m} dakika`, `${m} minutes`); };
  const move = trans.filter((x) => x.status !== "cancelled" && x.depart_at?.slice(0, 10) === now.day), spentToday = f.common.filter((e) => e.spent_on === now.day).reduce((s, e) => s + Number(e.amount_base), 0);
  const quick = [{ label: t("Harcama ekle", "Add expense"), icon: Plus, on: () => setSpend(true), hot: true }, { label: t("Biletler", "Tickets"), icon: FileText, on: () => setTickets(true) }, { label: t("Acil durum", "Emergency"), icon: HeartPulse, on: () => setSos(true) }];
  return (
    <section aria-label={t("Tatil modu", "Trip mode")}>
      <Cover src={trip.cover_url} className="flex min-h-80 flex-col justify-end rounded-photo text-white"><div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#0b1629]/95 via-[#0b1629]/55 to-[#0b1629]/25" />
        <div className="p-5 sm:p-8"><div className="flex items-start justify-between gap-4"><div><p className="text-lg opacity-95">{trip.name}</p><p className="num opacity-90">{t(`${all.length} günün ${n}. günü`, `Day ${n} of ${all.length}`)}, {fmt(now.day, "d MMMM EEEE", l)}, {now.time}</p></div>{w?.days[0] && <p className="flex items-center gap-2 font-display text-3xl font-bold"><WeatherIcon code={w.current?.weather_code ?? w.days[0].code} className="size-8" />{Math.round(w.current?.temperature_2m ?? w.days[0].max ?? 0)}°</p>}</div>
          <div className="mt-8">{current && <p className="mb-3 w-fit rounded-full bg-white/20 px-3 py-1 text-sm backdrop-blur">{t("Şu anda", "Right now")}: <b>{current.title}</b>{current.end_time && `, ${hm(current.end_time)} ${t("bitiyor", "ends")}`}</p>}
            {next ? <><p className="opacity-90">{t("Sıradaki", "Up next")}, {next.day !== now.day ? `${fmt(next.day, "d MMM", l)} ` : ""}{hm(next.start_time)}</p><h1 className="text-4xl sm:text-5xl">{next.title}</h1><p className="num mt-1 text-lg">{t(`${span(until)} sonra`, `in ${span(until)}`)}{next.place_name && `, ${next.place_name}`}</p>{(next.lat || next.address || next.place_name) && <Button asChild variant="glass" className="mt-4"><a href={directionsUrl({ lat: next.lat, lng: next.lng, name: next.place_name, address: next.address })} target="_blank" rel="noreferrer"><Navigation />{t("Yol tarifi", "Directions")}</a></Button>}</> : <h1 className="text-4xl">{t("Planlı başka bir şey yok. Keyfini çıkar.", "Nothing else planned. Enjoy.")}</h1>}</div></div></Cover>
      <div className="mt-3 grid grid-cols-4 gap-2.5">{quick.map((x) => <button key={x.label} onClick={x.on} className={cn("grid h-20 place-items-center content-center gap-1.5 rounded-panel border text-center text-[13px] font-semibold", x.hot ? "border-transparent bg-accent text-accent-fg" : "bg-surface hover:bg-raised")}><x.icon className="size-5.5" />{x.label}</button>)}<TripLink to="map" className="grid h-20 place-items-center content-center gap-1.5 rounded-panel border bg-surface text-center text-[13px] font-semibold hover:bg-raised"><MapIcon className="size-5.5" />{t("Harita", "Map")}</TripLink></div>
      <div className="mt-5"><PayBoard f={f} /></div>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.35fr_1fr]">
        <div><div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl">{t("Bugünün programı", "Today's programme")}</h2><button onClick={() => setEdit({ day: now.day })} className="text-sm font-semibold text-primary">{t("Ekle", "Add")}</button></div>
          {move.map((x) => { const T = TRANSPORTS[x.kind]; return <TripLink key={x.id} to="transport" className="mb-3 flex items-center gap-3 rounded-panel border border-primary bg-surface p-4"><T.icon className="size-6 text-primary" /><span className="flex-1"><b className="block">{x.from_place} – {x.to_place}</b><span className="num text-sm text-muted">{T[l]}, {fmt(x.depart_at!, "HH:mm", l)}{x.reservation_no && `, ${x.reservation_no}`}</span></span></TripLink>; })}
          {todays.length ? <div className="grid gap-2.5">{todays.map((a) => <ActivityRow key={a.id} a={a} clash={[]} who={who(a.id).map((i) => ({ name: travelerName(i), src: travelerAvatar(i) }))} onEdit={() => setEdit(a)} />)}</div> : <p className="text-muted">{t("Bugün için plan yok.", "No plans for today.")}</p>}</div>
        <div className="grid gap-5">{hotel && <section className="rounded-panel border bg-surface p-5"><h2 className="mb-1 flex items-center gap-2 text-xl"><Bed className="size-5 text-accent" />{hotel.name}</h2>{hotel.address && <p className="text-sm text-muted">{hotel.address}</p>}{hotel.reservation_no && <p className="mt-2 text-sm">{t("Rezervasyon no", "Reservation no.")} <b className="select-all">{hotel.reservation_no}</b></p>}{hotel.check_out && <p className="text-sm">{t("Çıkış", "Check-out")} {fmt(hotel.check_out, "d MMMM EEEE", l)}</p>}<div className="mt-3 flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><a href={directionsUrl(hotel)} target="_blank" rel="noreferrer"><Navigation />{t("Otele git", "Directions")}</a></Button>{hotel.phone && <Button asChild size="sm" variant="outline"><a href={`tel:${hotel.phone.replace(/[^+\d]/g, "")}`}><Phone />{t("Ara", "Call")}</a></Button>}</div></section>}
          <section className="rounded-panel border bg-surface p-5"><p className="text-sm text-muted">{t("Bugünkü ortak harcama", "Shared spending today")}</p><p className="num font-display text-3xl font-bold">{money(spentToday, trip.currency)}</p><TripLink to="tasks" className="mt-3 flex items-center gap-2 text-sm font-semibold text-primary"><ListChecks className="size-4" />{t("Yapılacaklar listesi", "Checklist")}</TripLink></section></div>
      </div>
      <ExpenseDialog draft={spend ? {} : null} onClose={() => setSpend(false)} /><ActivityDialog key={edit?.id ?? "n"} value={edit} onClose={() => setEdit(null)} />
      <Modal open={tickets} onOpenChange={setTickets} title={t("Biletler ve rezervasyonlar", "Tickets and bookings")}>{docs.filter((d) => ["ticket", "hotel", "insurance", "passport", "visa"].includes(d.kind)).length ? <div className="flex flex-wrap gap-2">{docs.filter((d) => ["ticket", "hotel", "insurance", "passport", "visa"].includes(d.kind)).map((d) => <DocChip key={d.id} d={d} />)}</div> : <p className="text-muted">{t("Görebildiğin bilet ya da rezervasyon belgesi yok.", "There are no tickets or bookings you can see.")}</p>}<TripLink to="documents" onClick={() => setTickets(false)} className="mt-4 inline-block font-semibold text-primary">{t("Tüm belgeler", "All documents")}</TripLink></Modal>
      <Modal open={sos} onOpenChange={setSos} title={t("Acil durum", "Emergency")}><a href="tel:112" className="flex items-center justify-between rounded-panel bg-bad p-5 text-bg"><span><b className="font-display text-4xl">112</b><span className="block text-sm">{t("Türkiye, Kıbrıs ve Avrupa Birliği ülkelerinde geçerli", "Works in Türkiye, Cyprus and EU countries")}</span></span><Phone className="size-8" /></a>
        {trip.emergency_info ? <p className="mt-4 whitespace-pre-wrap rounded-xl bg-raised p-4">{trip.emergency_info}</p> : <p className="mt-4 text-sm text-muted">{t(`${chosen[0]?.country ?? "Gittiğin ülke"} için yerel numaraları Tatil ayarlarından ekleyebilirsin.`, `Add local numbers for ${chosen[0]?.country ?? "your destination"} in Trip settings.`)}</p>}
        <ul className="mt-4 divide-y">{members.filter((m) => m.profiles?.phone || m.profiles?.emergency_phone).map((m) => <li key={m.user_id} className="flex flex-wrap items-center gap-2 py-3"><b className="flex-1">{userName(m.user_id)}</b>{m.profiles?.phone && <Button asChild size="sm" variant="outline"><a href={`tel:${m.profiles.phone.replace(/[^+\d]/g, "")}`}><Phone />{t("Ara", "Call")}</a></Button>}{m.profiles?.emergency_phone && <Button asChild size="sm" variant="outline"><a href={`tel:${m.profiles.emergency_phone.replace(/[^+\d]/g, "")}`}><HeartPulse />{t("Yakını", "Contact")}: {m.profiles.emergency_name || m.profiles.emergency_phone}</a></Button>}</li>)}</ul></Modal>
    </section>
  );
}
