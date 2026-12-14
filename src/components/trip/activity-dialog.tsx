"use client";
import { Route } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { act, api, explain, useTable } from "@/lib/data";
import { days, fmt, hm } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { PLACE_CATS, options } from "@/lib/labels";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { setPeople, useActivities } from "@/lib/trip-data";
import type { Activity, ActivityNote } from "@/lib/types";
import { EntityForm } from "../entity-form";
import { flushNotifications } from "../group/talk";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";
import { Textarea } from "../ui/input";

export function ActivityDialog({ value, onClose }: { value: Partial<Activity> | null; onClose: () => void }) {
  const { t } = useI18n();
  return <Modal open={!!value} onOpenChange={(o) => !o && onClose()} title={value?.id ? t("Aktiviteyi düzenle", "Edit activity") : t("Programa ekle", "Add to the programme")}>{value && <Body a={value} onClose={onClose} />}</Modal>;
}
function Body({ a, onClose }: { a: Partial<Activity>; onClose: () => void }) {
  const { trip, people, center } = useTrip(), { t, l } = useI18n(), { uid } = useMe(), { activities, who } = useActivities(), before = a.id ? who(a.id) : [], [busy, setBusy] = useState(false);
  const { rows: notes, loading } = useTable<ActivityNote>("activity_notes", { trip_id: trip.id, user_id: uid }), mine = notes.find((n) => n.activity_id === a.id)?.body ?? "", [note, setNote] = useState<string | null>(null);
  async function travel(v: Record<string, unknown>, set: (n: string, x: unknown) => void) {
    const prev = activities.filter((x) => x.id !== a.id && x.day === v.day && x.lat && x.lng && (x.start_time ?? "") <= String(v.start_time || "99")).at(-1);
    if (!prev || !v.lat || !v.lng) { toast.info(t("Süreyi hesaplamak için bu aktivitenin ve aynı gündeki öncekinin haritada konumu olmalı.", "Both this activity and the previous one that day need a location on the map.")); return; }
    setBusy(true);
    try { const r = await api<{ duration: number; distance: number }>(`/api/route-plan?points=${prev.lng},${prev.lat};${v.lng},${v.lat}`); const m = Math.max(1, Math.round(r.duration / 60)); set("travel_minutes", m); toast.success(t(`${prev.title} noktasından araçla ${m} dk, ${(r.distance / 1000).toFixed(1)} km`, `${m} min by car from ${prev.title}, ${(r.distance / 1000).toFixed(1)} km`)); } catch (e) { toast.error(explain((e as Error).message)); }
    setBusy(false);
  }
  const dayOpts = [...new Set([...days(trip.start_date, trip.end_date), ...(a.day ? [a.day] : [])])].sort();
  return (
    <EntityForm initial={{ currency: trip.currency, category: "other", cost_is_estimate: true, day: trip.start_date, ...a, start_time: hm(a.start_time), end_time: hm(a.end_time), participants: before }} submit={a.id ? t("Kaydet", "Save") : t("Programa ekle", "Add to the programme")}
      validate={(v) => (v.end_time && !v.start_time ? { start_time: t("Bitiş için başlangıç saati gerekir.", "An end time needs a start time.") } : null)}
      fields={[{ name: "title", label: t("Aktivite", "Activity"), type: "text", required: true, max: 200 }, { name: "day", label: t("Gün", "Day"), type: "select", options: dayOpts.map((d) => ({ value: d, label: fmt(d, "d MMMM EEEE", l) })) }, { name: "start_time", label: t("Başlangıç", "Start"), type: "time", half: true }, { name: "end_time", label: t("Bitiş", "End"), type: "time", half: true }, { name: "place_name", label: t("Mekân", "Venue"), type: "text" }, { name: "address", label: t("Konum", "Location"), type: "geo", near: center, hint: t("Haritada görünmesi için büyüteçle aratıp seç.", "Search and pick a result so it appears on the map.") }, { name: "category", label: t("Kategori", "Category"), type: "select", options: options(PLACE_CATS, l), half: true }, { name: "travel_minutes", label: t("Ulaşım süresi (dk)", "Travel time (min)"), type: "number", half: true }, { name: "cost", label: t("Kişi başı ücret", "Cost per person"), type: "money" }, { name: "cost_is_estimate", label: t("Bu ücret bir tahmin", "This cost is an estimate"), type: "toggle", show: (v) => Number(v.cost) > 0 }, { name: "participants", label: t("Katılanlar", "Who is going"), hint: t("Kimse seçilmezse herkes katılıyor sayılır.", "If nobody is selected, everyone is going."), type: "people", people }, { name: "reservation", label: t("Rezervasyon bilgisi", "Reservation details"), type: "text" }, { name: "reservation_url", label: t("Rezervasyon bağlantısı", "Reservation link"), type: "url", placeholder: "https://" }, { name: "notes", label: t("Ortak not", "Shared note"), type: "textarea" }]}
      onSubmit={async ({ participants, ...v }) => {
        const body = { ...v, start_time: v.start_time || null, end_time: v.end_time || null }, q = sb().from("activities");
        const { data, error } = a.id ? await q.update(body).eq("id", a.id).select("id").single() : await q.insert({ ...body, trip_id: trip.id, place_id: a.place_id ?? null, source: a.source ?? "manual", position: activities.filter((x) => x.day === v.day).length }).select("id").single();
        if (error) throw new Error(error.message);
        if (note !== null && note !== mine) await act(sb().from("activity_notes").upsert({ activity_id: data.id, trip_id: trip.id, user_id: uid, body: note }), ["activity_notes"]);
        await setPeople("activity_participants", "activity_id", data.id, trip.id, before, participants as string[]);
        if (await act(Promise.resolve({ error: null }), ["activities"], a.id ? t("Kaydedildi", "Saved") : t("Programa eklendi", "Added to the programme"))) { flushNotifications(); onClose(); }
      }}>
      {(v, set) => <div className="grid gap-4"><Button size="sm" variant="outline" busy={busy} className="justify-self-start" onClick={() => void travel(v, set)}><Route />{t("Önceki duraktan süreyi hesapla", "Work out travel from the previous stop")}</Button>
        <label className="grid gap-1.5 text-sm font-medium">{t("Kişisel notun (yalnızca sen görürsün)", "Your private note (only you see it)")}<Textarea disabled={loading} value={note ?? mine} maxLength={4000} onChange={(e) => setNote(e.target.value)} /></label></div>}
    </EntityForm>
  );
}
