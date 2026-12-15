"use client";
import { Check, ListTodo, Lock, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { act } from "@/lib/data";
import { fmt, zonedNow } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { TASK_KINDS, options } from "@/lib/labels";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { useActivities, usePlaces, useReadiness, useTasks, useTransports } from "@/lib/trip-data";
import { useApi } from "@/lib/data";
import { smartPack } from "@/lib/packing";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { Sparkles } from "lucide-react";
import type { Task, TaskKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EntityForm } from "../entity-form";
import { flushNotifications } from "../group/talk";
import { Button } from "../ui/button";
import { Modal, useConfirm } from "../ui/dialog";
import { Avatar, Badge, Empty, Menu, Meter, Panel, SectionHead, Segmented } from "../ui/misc";
import { ReadyList } from "./overview";

const STARTER: [TaskKind, string, string][] = [["ticket", "Biletleri al", "Buy tickets"], ["hotel", "Otel rezervasyonunu yap", "Book the hotel"], ["passport", "Pasaport süresini ve vizeyi kontrol et", "Check passport validity and visa"], ["insurance", "Seyahat sigortası yaptır", "Get travel insurance"], ["payment", "Kaporayı yatır", "Pay the deposit"], ["transfer", "Havalimanı transferini ayarla", "Arrange the airport transfer"], ["car", "Araç kirala", "Rent a car"], ["restaurant", "Akşam yemeği rezervasyonu yap", "Reserve a restaurant for dinner"]];
const PACK: [string, string][] = [["Pasaport ya da kimlik", "Passport or ID"], ["Şarj aleti ve powerbank", "Charger and power bank"], ["İlaçlar", "Medication"], ["Kişisel bakım ürünleri", "Toiletries"], ["Hava durumuna uygun kıyafet", "Clothes for the weather"], ["Rahat ayakkabı", "Comfortable shoes"], ["Güneş kremi", "Sunscreen"], ["Priz adaptörü", "Plug adapter"]];
export function Tasks() {
  const { trip, members, userName, avatar, isAdmin } = useTrip(), { uid } = useMe(), { t, l } = useI18n(), { rows } = useTasks(), [scope, setScope] = useState<Task["scope"]>("shared"), [edit, setEdit] = useState<Partial<Task> | null>(null), confirm = useConfirm(), f = useFinance(), ready = useReadiness(f);
  const list = rows.filter((x) => x.scope === scope).sort((a, b) => Number(a.done) - Number(b.done) || (a.due_on ?? "9").localeCompare(b.due_on ?? "9")), done = list.filter((x) => x.done).length, today = zonedNow(trip.timezone).day;
  const have = new Set(rows.filter((x) => x.scope === scope).map((x) => x.title)), starter = (scope === "shared" ? STARTER.map(([kind, a, b]) => ({ kind, title: t(a, b) })) : PACK.map(([a, b]) => ({ kind: "packing" as TaskKind, title: t(a, b) }))).filter((x) => !have.has(x.title));
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
      <div><SectionHead title={t("Yapılacaklar", "Checklist")}><Segmented label={t("Liste", "List")} value={scope} onChange={setScope} items={[{ value: "shared", label: t("Ortak", "Shared") }, { value: "personal", label: <><Lock />{t("Kişisel", "Personal")}</> }]} /><Button onClick={() => setEdit({ scope })}>{t("Görev ekle", "Add task")}</Button></SectionHead>
        {list.length > 0 && <div className="mb-4"><p className="mb-1.5 text-sm text-muted">{t(`${list.length} görevin ${done} tanesi tamam`, `${done} of ${list.length} done`)}</p><Meter label={t("Tamamlanan", "Completed")} value={done} max={list.length} tone="good" /></div>}
        {!list.length && <Empty icon={ListTodo} title={scope === "shared" ? t("Ortak liste boş", "The shared list is empty") : t("Kişisel listen boş", "Your personal list is empty")} body={scope === "personal" ? t("Bu listeyi yalnızca sen görürsün.", "Only you can see this list.") : undefined} />}
        {list.length > 0 && <Panel className="p-1 sm:p-1.5"><ul className="divide-y">{list.map((x) => { const K = TASK_KINDS[x.kind], late = !x.done && x.due_on && x.due_on < today; return <li key={x.id} className="flex items-center gap-3 p-2.5">
          <button role="checkbox" aria-checked={x.done} aria-label={x.title} onClick={() => void act(sb().from("tasks").update({ done: !x.done, done_at: x.done ? null : new Date().toISOString(), done_by: x.done ? null : uid }).eq("id", x.id), ["tasks"])} className={cn("grid size-7 shrink-0 place-items-center rounded-lg border-2", x.done && "border-good bg-good text-bg")}>{x.done && <Check className="size-4" />}</button>
          <div className="min-w-0 flex-1"><p className={cn("font-medium", x.done && "text-muted line-through")}>{x.title}</p><p className="flex flex-wrap items-center gap-x-3 text-[13px] text-muted"><span className="flex items-center gap-1"><K.icon className="size-3.5" />{K[l]}</span>{x.due_on && <span className={cn(late && "font-semibold text-bad")}>{fmt(x.due_on, "d MMMM", l)}{late && ` (${t("gecikti", "overdue")})`}</span>}</p></div>
          {x.assignee && <span className="flex items-center gap-2 text-sm text-muted"><span className="max-sm:sr-only">{userName(x.assignee).split(" ")[0]}</span><Avatar name={userName(x.assignee)} src={avatar(x.assignee)} className="size-8 text-[11px]" /></span>}
          <Menu label={t(`${x.title} için işlemler`, `Actions for ${x.title}`)} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: () => setEdit(x) }, (x.created_by === uid || isAdmin) && { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t("Görev silinsin mi?", "Delete this task?"), action: t("Sil", "Delete") })) await act(sb().from("tasks").delete().eq("id", x.id), ["tasks"]); } }]} /></li>; })}</ul></Panel>}
        {scope === "personal" && <SmartPack have={have} />}
        {scope === "shared" && starter.length > 0 && <div className="mt-5"><p className="mb-2 text-sm font-medium">{scope === "shared" ? t("Hazır görevler", "Suggested tasks") : t("Valiz önerileri", "Packing suggestions")}</p><div className="flex flex-wrap gap-2">{starter.map((x) => <button key={x.title} onClick={() => void act(sb().from("tasks").insert({ ...x, scope, trip_id: trip.id }), ["tasks"])} className="h-9 rounded-full border border-dashed px-3 text-sm hover:bg-raised">+ {x.title}</button>)}<button onClick={() => void act(sb().from("tasks").insert(starter.map((x) => ({ ...x, scope, trip_id: trip.id }))), ["tasks"], t("Liste eklendi", "List added"))} className="h-9 rounded-full px-3 text-sm font-semibold text-primary">{t("Hepsini ekle", "Add all")}</button></div></div>}
      </div>
      <Panel><h2 className="mb-3 flex items-center gap-2">{t("Eksik hazırlıklar", "Still missing")}{ready.length > 0 && <Badge tone="warn">{ready.length}</Badge>}</h2><ReadyList items={ready} /></Panel>
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? t("Görevi düzenle", "Edit task") : t("Yeni görev", "New task")}>{edit && <EntityForm initial={{ kind: "other", ...edit }} submit={t("Kaydet", "Save")} fields={[{ name: "title", label: t("Görev", "Task"), type: "text", required: true, max: 200 }, { name: "kind", label: t("Tür", "Type"), type: "select", options: options(TASK_KINDS, l), half: true }, { name: "due_on", label: t("Son tarih", "Due date"), type: "date", half: true }, edit.scope === "shared" && { name: "assignee", label: t("Kime atansın?", "Assign to"), type: "select", empty: t("Kimseye", "Nobody"), options: members.map((m) => ({ value: m.user_id, label: userName(m.user_id) })) }]}
        onSubmit={async (v) => { const q = sb().from("tasks"); if (await act(edit.id ? q.update(v).eq("id", edit.id) : q.insert({ ...v, scope: edit.scope, trip_id: trip.id }), ["tasks"], t("Kaydedildi", "Saved"))) { setEdit(null); flushNotifications(); } }} />}</Modal>
    </div>
  );
}

/** Packing suggestions from the trip's own facts (weather there, the plans, flights, children), each with its reason. */
function SmartPack({ have }: { have: Set<string> }) {
  const { trip, chosen, center, people } = useTrip(), { t, l } = useI18n(), { activities } = useActivities(), places = usePlaces().rows, trans = useTransports().rows;
  const w = useApi<{ kind: string; days: { max: number | null; min: number | null; rain: number | null; code: number | null }[] }>(center ? `/api/weather?lat=${center.lat}&lng=${center.lng}&from=${trip.start_date}&to=${trip.end_date}` : null).data;
  const items = smartPack({
    nights: differenceInCalendarDays(parseISO(trip.end_date), parseISO(trip.start_date)), weather: w?.days ?? null, measured: !!w && w.kind !== "forecast",
    categories: [...activities.map((a) => a.category), ...places.map((p) => p.category)], titles: activities.map((a) => `${a.title} ${a.place_name}`),
    countries: chosen.map((c) => (c.country_code ?? "").toUpperCase()), flight: trans.some((x) => x.kind === "flight" && x.status !== "cancelled"), kids: people.some((x) => x.kind === "child"),
  }).filter((x) => !have.has(t(x.tr, x.en)));
  if (!items.length) return null;
  const add = (list: typeof items) => act(sb().from("tasks").insert(list.map((x) => ({ title: t(x.tr, x.en), kind: "packing" as TaskKind, scope: "personal", trip_id: trip.id }))), ["tasks"], list.length > 1 ? t("Valiz listesi eklendi", "Packing list added") : undefined);
  return (
    <Panel className="mt-5 p-4">
      <div className="mb-3 flex items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-accent" />{t("Akıllı valiz listesi", "Smart packing list")}</h3>
        <p className="text-[13px] text-muted">{!center ? t("Şehir seçilince hava durumuna göre de öneri gelir.", "Pick a city to get weather-based items too.") : !w ? t("Hava durumu yükleniyor…", "Loading the weather…") : w.kind === "forecast" ? t("Hava tahmini, program ve yolculuklarına göre.", "From the forecast, your plans and travel.") : t("Geçen yılın aynı tarihlerdeki havası, program ve yolculuklarına göre.", "From last year's weather on these dates, your plans and travel.")}</p></div>
        <Button size="sm" onClick={() => void add(items)}>{t("Hepsini ekle", "Add all")}</Button></div>
      <ul className="grid gap-1.5">{items.map((x) => <li key={x.tr}><button onClick={() => void add([x])} className="flex w-full items-start gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-raised"><span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-dashed text-[13px] text-primary">+</span><span><span className="block text-sm font-medium">{t(x.tr, x.en)}</span><span className="block text-[12px] text-muted">{l === "tr" ? x.why.tr : x.why.en}</span></span></button></li>)}</ul>
    </Panel>
  );
}
