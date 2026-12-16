"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertTriangle, CalendarDays, Car, Copy, ExternalLink, GripVertical, List, MapPin, Pencil, Plus, Rows3, Trash2, MessagesSquare } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { act, useTable } from "@/lib/data";
import { days, findConflicts, fmt, fromMins, hm, mins, zonedNow } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { PLACE_CATS } from "@/lib/labels";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { useActivities, useHotels } from "@/lib/trip-data";
import type { Activity, ActivityNote } from "@/lib/types";
import { tint } from "@/lib/tints";
import { cn, safeUrl } from "@/lib/utils";
import { DayRibbon } from "../day-ribbon";
import { Button } from "../ui/button";
import { useConfirm } from "../ui/dialog";
import { Badge, Loading, Menu, People, SectionHead, Segmented } from "../ui/misc";
import { useWeather, WeatherIcon } from "../weather";
import { ActivityDialog } from "./activity-dialog";
import { mapsUrl } from "./link";

const dur = (a: Activity) => { if (!a.start_time || !a.end_time) return null; const d = mins(a.end_time) - mins(a.start_time); return d > 0 ? d : d + 1440; };
export function Program() {
  const { trip, people, travelerName, travelerAvatar, center } = useTrip(), { t, l, money } = useI18n(), { activities, who, loading } = useActivities(), hotels = useHotels().rows, today = zonedNow(trip.timezone).day;
  const asked = useSearchParams().get("day"); // from the evening note: open on that day
  const [view, setView] = useState<"list" | "timeline" | "calendar">("list"), [day, setDay] = useState<string>(asked && asked >= trip.start_date && asked <= trip.end_date ? asked : today >= trip.start_date && today <= trip.end_date ? today : trip.start_date), [edit, setEdit] = useState<Partial<Activity> | null>(null), [drag, setDrag] = useState<Activity | null>(null);
  useEffect(() => { if (asked) setTimeout(() => document.getElementById(`day-${asked}`)?.scrollIntoView({ block: "start" }), 300); }, [asked]);
  const { data: weather } = useWeather(center, trip.start_date, trip.end_date);
  const all = [...new Set([...days(trip.start_date, trip.end_date), ...activities.map((a) => a.day)])].sort();
  const clash = useMemo(() => findConflicts(activities.map((a) => ({ ...a, travelers: who(a.id) }))), [activities, who]);
  const info = Object.fromEntries(all.map((d) => { const w = weather?.days.find((x) => x.day === d); return [d, { activities: activities.filter((a) => a.day === d).length, weather: w && w.max !== null ? <span className="flex items-center gap-0.5"><WeatherIcon code={w.code} className="size-3.5" />{Math.round(w.max)}°</span> : undefined }]; }));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  async function move(a: Activity, patch: Partial<Activity>, order?: string[]) {
    const old = { day: a.day, start_time: a.start_time, end_time: a.end_time, position: a.position };
    const ok = await act(sb().from("activities").update(patch).eq("id", a.id), order ? [] : ["activities"]);
    if (ok && order) { await Promise.all(order.map((id, position) => sb().from("activities").update({ position }).eq("id", id))); await act(Promise.resolve({ error: null }), ["activities"]); }
    if (ok) toast.success(t(`${a.title} taşındı`, `${a.title} moved`), { action: { label: t("Geri al", "Undo"), onClick: () => void act(sb().from("activities").update(old).eq("id", a.id), ["activities"]) } });
  }
  function drop(e: DragEndEvent) {
    setDrag(null);
    const a = activities.find((x) => x.id === e.active.id), over = e.over?.id ? String(e.over.id) : null;
    if (!a || !over || over === a.id) return;
    const target = over.startsWith("day:") ? over.slice(4) : activities.find((x) => x.id === over)?.day;
    if (!target) return;
    const rest = activities.filter((x) => x.day === target && x.id !== a.id), full = activities.filter((x) => x.day === target), oi = full.findIndex((x) => x.id === over);
    let at = over.startsWith("day:") ? rest.length : rest.findIndex((x) => x.id === over);
    if (a.day === target && oi > full.findIndex((x) => x.id === a.id)) at++;
    const prev = rest[at - 1], next = rest[at], d = dur(a) ?? 60;
    // times follow the new slot: right after the previous item, or just before the next one
    let start: number | null = null;
    if (a.start_time) {
      const sameSlot = (!prev?.start_time || prev.start_time <= a.start_time) && (!next?.start_time || a.start_time <= next.start_time);
      if (sameSlot) start = mins(a.start_time);
      else if (prev?.start_time) start = mins(prev.end_time ?? prev.start_time) + (prev.end_time ? 0 : 60) + (a.travel_minutes ?? 0);
      else if (next?.start_time) start = Math.max(0, mins(next.start_time) - (next.travel_minutes ?? 0) - d);
      if (start !== null && start >= 1440) start = null;
    }
    const order = [...rest.slice(0, at).map((x) => x.id), a.id, ...rest.slice(at).map((x) => x.id)];
    void move(a, { day: target, start_time: start === null ? null : fromMins(start), end_time: start === null || !a.end_time ? null : fromMins(start + d) }, order);
  }
  const dayCost = (d: string) => activities.filter((a) => a.day === d && Number(a.cost) > 0).reduce<Record<string, number>>((m, a) => { m[a.currency] = (m[a.currency] ?? 0) + Number(a.cost) * (who(a.id).length || people.length); return m; }, {});
  const cardProps = (a: Activity) => ({ a, who: (who(a.id).length ? who(a.id) : []).map((i) => ({ name: travelerName(i), src: travelerAvatar(i) })), clash: (clash.get(a.id) ?? []).map((i) => activities.find((x) => x.id === i)?.title ?? ""), onEdit: () => setEdit(a) });
  if (loading) return <Loading />;
  return (
    <>
      <SectionHead title={t("Günlük program", "Daily programme")}><Button onClick={() => setEdit({ day })}><Plus />{t("Aktivite ekle", "Add activity")}</Button></SectionHead>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><Segmented label={t("Görünüm", "View")} value={view} onChange={setView} items={[{ value: "list", label: <><List />{t("Liste", "List")}</> }, { value: "timeline", label: <><Rows3 />{t("Zaman çizelgesi", "Timeline")}</> }, { value: "calendar", label: <><CalendarDays />{t("Takvim", "Calendar")}</> }]} />{activities.length > 0 && <p className="num text-sm text-muted">{t(`${activities.length} aktivite, ${all.filter((d) => activities.some((a) => a.day === d)).length}/${all.length} gün dolu`, `${activities.length} activities, ${all.filter((d) => activities.some((a) => a.day === d)).length}/${all.length} days planned`)}</p>}</div>
      {view !== "calendar" && <DayRibbon start={trip.start_date} end={trip.end_date} zone={trip.timezone} info={info} value={day} onSelect={(d) => { setDay(d); document.getElementById(`day-${d}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} covered={(d) => hotels.some((h) => h.status === "booked" && h.check_in && h.check_out && h.check_in <= d && d < h.check_out)} />}
      {clash.size > 0 && <p role="status" className="my-3 flex items-center gap-2 rounded-xl bg-warn/12 px-4 py-2.5 text-sm text-warn"><AlertTriangle className="size-4 shrink-0" />{t(`${clash.size} aktivitenin saati çakışıyor. Ulaşım süresi de hesaba katılır.`, `${clash.size} activities clash. Travel time is counted too.`)}</p>}
      {view === "list" && (
        <DndContext id="program" sensors={sensors} collisionDetection={closestCenter} onDragStart={(e) => setDrag(activities.find((a) => a.id === e.active.id) ?? null)} onDragCancel={() => setDrag(null)} onDragEnd={drop}>
          <div className="mt-5 grid gap-7">{all.map((d, i) => { const list = activities.filter((a) => a.day === d), cost = Object.entries(dayCost(d)); return (
            <DayDrop key={d} d={d}><div className="mb-3 flex items-center gap-3">
                <span className={cn("grid w-12 shrink-0 place-items-center rounded-xl py-1.5", d === today ? "bg-accent text-accent-fg" : "bg-primary/10 text-primary")}><span className="num font-display text-xl font-bold leading-none">{fmt(d, "d", l)}</span><span className="text-[11px] font-semibold">{fmt(d, "EEE", l)}</span></span>
                <div className="min-w-0 flex-1"><h3 className="text-lg leading-tight">{d >= trip.start_date && d <= trip.end_date ? t(`${i + 1}. gün`, `Day ${i + 1}`) : t("Tatil dışı", "Outside the trip")}{d === today && <span className="ml-2 rounded-full bg-accent/12 px-2 py-0.5 align-middle text-[12px] font-semibold text-accent">{t("Bugün", "Today")}</span>}</h3><p className="text-[13px] text-muted">{fmt(d, "d MMMM EEEE", l)}{list.length > 0 && `, ${t(`${list.length} aktivite`, `${list.length} activities`)}`}{cost.length > 0 && `, ${cost.map(([c, n]) => money(n, c)).join(" + ")}`}</p></div>
                <Button variant="ghost" size="iconSm" aria-label={t(`${fmt(d, "d MMMM", l)} gününe aktivite ekle`, `Add an activity on ${fmt(d, "d MMMM", l)}`)} onClick={() => setEdit({ day: d })}><Plus /></Button>
              </div>
              <SortableContext items={list.map((a) => a.id)} strategy={verticalListSortingStrategy}>{list.length ? <ol className="relative grid gap-2.5 before:absolute before:bottom-4 before:left-[4.35rem] before:top-4 before:w-0.5 before:bg-line max-sm:before:left-[3.6rem]">{list.map((a) => <SortRow key={a.id} {...cardProps(a)} />)}</ol> : <button onClick={() => setEdit({ day: d })} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-panel border border-dashed px-4 text-sm text-muted transition-colors hover:border-primary/50 hover:bg-raised hover:text-ink"><Plus aria-hidden className="size-4" />{t("Bu gün boş. Aktivite ekle ya da buraya sürükle.", "Nothing planned. Add an activity or drag one here.")}</button>}</SortableContext></DayDrop>); })}</div>
          <DragOverlay>{drag && <div className="rounded-panel border border-primary bg-surface p-4 shadow-2xl"><b>{drag.title}</b></div>}</DragOverlay>
        </DndContext>
      )}
      {view === "timeline" && <Timeline day={day} all={all} activities={activities} clash={clash} onEdit={setEdit} onMove={(a, p) => void move(a, p)} />}
      {view === "calendar" && <Calendar activities={activities} clash={clash} onDay={(d) => { setDay(d); setView("list"); setTimeout(() => document.getElementById(`day-${d}`)?.scrollIntoView({ block: "start" }), 60); }} onAdd={(d) => setEdit({ day: d })} />}
      <ActivityDialog key={edit?.id ?? edit?.day} value={edit} onClose={() => setEdit(null)} />
    </>
  );
}
function DayDrop({ d, children }: { d: string; children: React.ReactNode }) { const { setNodeRef, isOver } = useDroppable({ id: `day:${d}` }); return <section ref={setNodeRef} id={`day-${d}`} className={cn("scroll-mt-24 rounded-panel", isOver && "outline-2 outline-dashed outline-primary")}>{children}</section>; }
type RowProps = { a: Activity; who: { name: string; src?: string | null }[]; clash: string[]; onEdit: () => void };
function SortRow(p: RowProps) {
  const { setNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id: p.a.id }), { t } = useI18n();
  return <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(isDragging && "opacity-40")}><ActivityRow {...p} handle={<button {...attributes} {...listeners} aria-label={t(`${p.a.title} sırasını değiştir`, `Reorder ${p.a.title}`)} className="no-print grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-raised"><GripVertical className="size-4" /></button>} /></li>;
}
export function ActivityRow({ a, who, clash, onEdit, handle }: RowProps & { handle?: React.ReactNode }) {
  const { t, l, money } = useI18n(), { trip } = useTrip(), { uid } = useMe(), confirm = useConfirm(), router = useRouter(), C = PLACE_CATS[a.category] ?? PLACE_CATS.other;
  const { rows: notes } = useTable<ActivityNote>("activity_notes", { trip_id: trip.id, user_id: uid }), note = notes.find((n) => n.activity_id === a.id)?.body;
  return (
    <div className="grid grid-cols-[2.9rem_1fr] gap-3 sm:grid-cols-[3.6rem_1fr] sm:gap-4">
      <p className="num relative pt-4 text-right text-sm font-semibold">{hm(a.start_time) || <span className="font-normal text-muted">{t("saatsiz", "any time")}</span>}{a.end_time && <span className="block font-normal text-muted">{hm(a.end_time)}</span>}</p>
      <article className={cn("relative z-[1] rounded-panel border bg-surface p-3.5 print-break", clash.length > 0 && "border-warn")}>
        <div className="flex items-start gap-3"><span role="img" aria-label={C[l]} className="sticker size-9 shrink-0" style={tint(a.category)}><C.icon className="size-4.5" /></span><div className="min-w-0 flex-1"><h4 className="font-semibold leading-snug">{a.title}</h4>
          {(a.place_name || a.address) && <a href={mapsUrl({ lat: a.lat, lng: a.lng, name: a.place_name, address: a.address })} target="_blank" rel="noreferrer" className="mt-0.5 flex items-center gap-1 text-sm text-muted hover:text-primary"><MapPin className="size-3.5 shrink-0" /><span className="truncate">{[a.place_name, a.address].filter(Boolean).join(", ")}</span></a>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">{Number(a.cost) > 0 && <Badge>{money(a.cost, a.currency)} {t("kişi başı", "each")}{a.cost_is_estimate && `, ${t("tahmini", "estimate")}`}</Badge>}{a.travel_minutes ? <Badge><Car />{t(`${a.travel_minutes} dk yol`, `${a.travel_minutes} min travel`)}</Badge> : null}{a.reservation && <Badge tone="good">{a.reservation}</Badge>}{safeUrl(a.reservation_url) && <a className="inline-flex items-center gap-1 text-sm font-medium text-primary" href={safeUrl(a.reservation_url)} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" />{t("Rezervasyon", "Reservation")}</a>}{who.length > 0 && <People people={who} max={4} />}</div>
          {a.notes && <p className="mt-2 whitespace-pre-wrap text-sm">{a.notes}</p>}{note && <p className="mt-2 whitespace-pre-wrap border-l-3 border-sun pl-2.5 text-sm text-muted">{note}</p>}
          {clash.length > 0 && <p className="mt-2 flex items-start gap-1.5 text-sm text-warn"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{t("Çakışıyor", "Clashes with")}: {clash.join(", ")}</p>}</div>
          <div className="-mr-1.5 -mt-1.5 flex">{handle}<Menu label={t(`${a.title} için işlemler`, `Actions for ${a.title}`)} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: onEdit }, { label: t("Sohbette konuş", "Discuss in chat"), icon: MessagesSquare, onSelect: () => router.push(`/app/trips/${trip.id}/chat?ref=activity:${a.id}`) }, { label: t("Kopyala", "Duplicate"), icon: Copy, onSelect: () => { const { id: _i, created_by: _c, ...x } = a as Activity & Record<string, unknown>; delete x.created_at; delete x.updated_by; void act(sb().from("activities").insert({ ...x, title: a.title }), ["activities"], t("Kopyalandı", "Duplicated")); } }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t(`${a.title} silinsin mi?`, `Delete ${a.title}?`), action: t("Sil", "Delete") })) await act(sb().from("activities").delete().eq("id", a.id), ["activities"], t("Silindi", "Deleted")); } }]} /></div></div>
      </article>
    </div>
  );
}

const PX = 52; // one hour
/** True on screens at least 640 px wide. Server render assumes a phone, so nothing overflows before hydration. */
const useWide = () => useSyncExternalStore((f) => { const m = matchMedia("(min-width: 640px)"); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia("(min-width: 640px)").matches, () => false);
function Timeline({ day, all, activities, clash, onEdit, onMove }: { day: string; all: string[]; activities: Activity[]; clash: Map<string, string[]>; onEdit: (a: Partial<Activity>) => void; onMove: (a: Activity, p: Partial<Activity>) => void }) {
  const { t, l } = useI18n(), n = useWide() ? 3 : 1, i = Math.max(0, Math.min(all.indexOf(day), all.length - n)), cols = all.slice(i, i + n), shown = activities.filter((a) => cols.includes(a.day) && a.start_time);
  const from = Math.min(8, ...shown.map((a) => Math.floor(mins(a.start_time!) / 60))), sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }));
  return (
    <DndContext id="timeline" sensors={sensors} onDragEnd={(e) => { const a = activities.find((x) => x.id === e.active.id); if (!a) return; const d = dur(a), m = Math.max(0, Math.min(1425, Math.round((mins(a.start_time!) + (e.delta.y / PX) * 60) / 15) * 15)), to = e.over ? String(e.over.id).slice(4) : a.day; if (m === mins(a.start_time!) && to === a.day) return; onMove(a, { day: to, start_time: fromMins(m), end_time: d === null ? null : fromMins(m + d) }); }}>
      <div className="mt-4 overflow-x-auto rounded-panel border bg-surface"><div className={cn("grid", n > 1 && "min-w-[34rem]")} style={{ gridTemplateColumns: `3.25rem repeat(${cols.length},minmax(0,1fr))` }}>
        <span />{cols.map((d) => <p key={d} className={cn("border-l p-2.5 text-center text-sm font-semibold", d === day && "text-primary")}>{fmt(d, "EEE d MMM", l)}{activities.filter((a) => a.day === d && !a.start_time).map((a) => <button key={a.id} onClick={() => onEdit(a)} className="mt-1 block w-full truncate rounded-md bg-raised px-2 py-1 text-left text-[13px] font-medium text-ink">{a.title}</button>)}</p>)}
        <div className="border-t">{Array.from({ length: 24 - from }, (_, k) => <p key={k} className="num pr-2 text-right text-[12px] text-muted" style={{ height: PX }}>{String(from + k).padStart(2, "0")}:00</p>)}</div>
        {cols.map((d) => <TimeCol key={d} d={d} hours={24 - from} onAdd={(m) => onEdit({ day: d, start_time: fromMins(from * 60 + m) })}>{shown.filter((a) => a.day === d).map((a) => { const peers = shown.filter((x) => x.day === d && clash.get(a.id)?.includes(x.id)), slot = peers.filter((x) => shown.indexOf(x) < shown.indexOf(a)).length; return <Block key={a.id} a={a} top={((mins(a.start_time!) - from * 60) / 60) * PX} height={Math.max(26, (Math.min(dur(a) ?? 45, 1440 - mins(a.start_time!)) / 60) * PX - 2)} left={peers.length ? (slot / (peers.length + 1)) * 100 : 0} width={100 / (peers.length + 1)} warn={clash.has(a.id)} onEdit={() => onEdit(a)} />; })}</TimeCol>)}
      </div></div><p className="mt-2 text-[13px] text-muted">{n > 1 ? t("Aktiviteyi sürükleyerek saatini ya da gününü değiştir. Boş bir saate dokunarak ekle.", "Drag an activity to change its time or day. Tap an empty hour to add one.") : t("Günü yukarıdan seç. Aktiviteyi basılı tutup sürükleyerek saatini değiştir, boş bir saate dokunarak ekle.", "Pick the day above. Press and drag an activity to change its time, tap an empty hour to add one.")}</p>
    </DndContext>
  );
}
function TimeCol({ d, hours, children, onAdd }: { d: string; hours: number; children: React.ReactNode; onAdd: (m: number) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${d}` }), { t } = useI18n();
  return <div ref={setNodeRef} className={cn("relative border-l border-t", isOver && "bg-primary/6")}>{Array.from({ length: hours }, (_, k) => <button key={k} tabIndex={-1} aria-label={t("Bu saate ekle", "Add at this hour")} onClick={() => onAdd(k * 60)} className="block w-full border-b border-line/60 hover:bg-raised/60" style={{ height: PX }} />)}{children}</div>;
}
function Block({ a, top, height, left, width, warn, onEdit }: { a: Activity; top: number; height: number; left: number; width: number; warn: boolean; onEdit: () => void }) {
  const { setNodeRef, transform, isDragging, attributes, listeners } = useDraggable({ id: a.id });
  return <button ref={setNodeRef} {...attributes} {...listeners} onClick={onEdit} style={{ top, height, left: `${left}%`, width: `calc(${width}% - 4px)`, transform: CSS.Translate.toString(transform) }} className={cn("absolute ml-0.5 touch-none overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left text-[13px] leading-tight", warn ? "border-warn bg-[color-mix(in_oklab,var(--warn)_16%,var(--surface))]" : "border-primary bg-[color-mix(in_oklab,var(--primary)_14%,var(--surface))]", isDragging && "z-10 shadow-xl")}><b className="block truncate">{a.title}</b><span className="num text-muted">{hm(a.start_time)}{a.end_time && `–${hm(a.end_time)}`}</span></button>;
}
function Calendar({ activities, clash, onDay, onAdd }: { activities: Activity[]; clash: Map<string, string[]>; onDay: (d: string) => void; onAdd: (d: string) => void }) {
  const { trip } = useTrip(), { l, t } = useI18n(), wide = useWide(), list = days(trip.start_date, trip.end_date), lead = (new Date(trip.start_date + "T12:00").getDay() + 6) % 7;
  const head = Array.from({ length: 7 }, (_, i) => <p key={i} className="text-center text-[13px] text-muted">{fmt(`2024-01-0${i + 1}`, wide ? "EEEE" : "EEEEEE", l)}</p>);
  if (!wide) return ( // phones: seven narrow columns with a dot per activity; a tap opens the day in the list
    <div className="mt-4 grid gap-3"><div className="grid grid-cols-7 gap-1">{head}
      {list.map((d, i) => { const a = activities.filter((x) => x.day === d), warn = a.some((x) => clash.has(x.id)); return <button key={d} type="button" onClick={() => (a.length ? onDay(d) : onAdd(d))} style={i === 0 ? { gridColumnStart: lead + 1 } : undefined} aria-label={`${fmt(d, "d MMMM EEEE", l)}: ${a.length ? t(`${a.length} aktivite`, `${a.length} activities`) : t("boş, eklemek için dokun", "empty, tap to add")}`} className={cn("flex aspect-[4/5] min-w-0 flex-col items-center justify-start gap-1 rounded-lg border bg-surface pt-1.5", a.length && "border-primary/40")}><span className="font-display text-base font-bold">{fmt(d, "d", l)}</span><span aria-hidden className="flex flex-wrap justify-center gap-0.5 px-0.5">{a.slice(0, 6).map((x) => <i key={x.id} className={cn("size-1.5 rounded-full", clash.has(x.id) ? "bg-warn" : "bg-primary")} />)}</span>{warn && <AlertTriangle aria-hidden className="size-3 text-warn" />}</button>; })}</div>
      <ul className="grid gap-2">{list.filter((d) => activities.some((x) => x.day === d)).map((d) => <li key={d}><button type="button" onClick={() => onDay(d)} className="flex w-full items-start gap-3 rounded-xl border bg-surface p-3 text-left"><span className="w-12 shrink-0 text-center"><b className="block font-display text-xl leading-none">{fmt(d, "d", l)}</b><span className="text-[12px] text-muted">{fmt(d, "EEE", l)}</span></span><span className="grid min-w-0 flex-1 gap-1">{activities.filter((x) => x.day === d).slice(0, 4).map((x) => <span key={x.id} className={cn("truncate text-sm", clash.has(x.id) && "text-warn")}><span className="num text-muted">{hm(x.start_time) || "··:··"}</span> {x.title}</span>)}</span></button></li>)}</ul>
    </div>
  );
  return (
    <div className="mt-4 overflow-x-auto"><div className="grid min-w-[40rem] grid-cols-7 gap-1.5">{head}
      {list.map((d, i) => { const a = activities.filter((x) => x.day === d); return <div key={d} style={i === 0 ? { gridColumnStart: lead + 1 } : undefined} className="flex min-h-32 flex-col rounded-xl border bg-surface p-2"><button onClick={() => onDay(d)} className="self-start rounded px-1 font-display text-lg font-bold hover:text-primary" aria-label={fmt(d, "d MMMM EEEE", l)}>{fmt(d, "d", l)}</button><ul className="grid flex-1 content-start gap-1">{a.slice(0, 4).map((x) => <li key={x.id}><button onClick={() => onDay(d)} className={cn("block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[12px]", clash.has(x.id) ? "bg-warn/15 text-warn" : "bg-primary/10")}>{hm(x.start_time)} {x.title}</button></li>)}{a.length > 4 && <li className="text-[12px] text-muted">+{a.length - 4}</li>}</ul>{!a.length && <button onClick={() => onAdd(d)} className="text-left text-[13px] text-muted hover:text-primary">{t("Ekle", "Add")}</button>}</div>; })}</div></div>
  );
}
