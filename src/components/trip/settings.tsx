"use client";
import { ImagePlus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { act, purge } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { CURRENCIES } from "@/lib/money";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { setPeople, useActivities, useDocs } from "@/lib/trip-data";
import { CoverPicker } from "../cover";
import { EntityForm, PeoplePicker } from "../entity-form";
import { flushNotifications } from "../group/talk";
import { Button } from "../ui/button";
import { useConfirm } from "../ui/dialog";
import { Panel, SectionHead } from "../ui/misc";

const ZONES = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["Europe/Istanbul", "Asia/Nicosia", "Europe/London"];
export function TripSettings() {
  const { trip, people, travelers, canEdit, chosen } = useTrip(), { t } = useI18n(), confirm = useConfirm(), router = useRouter(), { activities } = useActivities(), docs = useDocs().rows;
  const ids = people.map((p) => p.id);
  async function remove() {
    if (!(await confirm({ title: t(`${trip.name} silinsin mi?`, `Delete ${trip.name}?`), body: t("Program, harcamalar, belgeler ve fotoğraflar herkes için kalıcı olarak silinir.", "The programme, expenses, documents and photos are deleted for everyone, permanently."), action: t("Kalıcı olarak sil", "Delete permanently") }))) return;
    if (await act(purge("trip", trip.id), ["trips", "groups"])) router.replace("/app/trips");
  }
  return (
    <div className="grid max-w-2xl gap-6">
      <SectionHead title={t("Tatil ayarları", "Trip settings")} />
      <Panel><PeoplePicker label={t("Katılımcılar", "Travellers")} hint={t("Çift, aile ve hesabı olmayan kişileri grubun Üyeler bölümünden yönetebilirsin.", "Manage couples, families and people without an account in the group's Members tab.")} people={travelers} value={ids} onChange={(v) => void setPeople("trip_participants", "trip_id", trip.id, trip.id, ids, v)} /></Panel>
      {canEdit ? <Panel><h2 className="mb-4">{t("Tatil bilgileri", "Trip details")}</h2>
        <EntityForm key={trip.start_date + trip.end_date} initial={{ ...trip }} submit={t("Kaydet", "Save")} validate={(v) => (v.start_date && v.end_date && String(v.end_date) < String(v.start_date) ? { end_date: t("Dönüş, gidişten önce olamaz.", "The end cannot be before the start.") } : null)}
          fields={[{ name: "name", label: t("Tatil adı", "Trip name"), type: "text", required: true, max: 120 }, { name: "start_date", label: t("Gidiş", "Start"), type: "date", required: true, half: true }, { name: "end_date", label: t("Dönüş", "End"), type: "date", required: true, half: true }, { name: "status", label: t("Durum", "Status"), type: "select", options: [{ value: "planning", label: t("Planlanıyor", "Planning") }, { value: "confirmed", label: t("Kesinleşti", "Confirmed") }, { value: "cancelled", label: t("İptal edildi", "Cancelled") }], half: true }, { name: "timezone", label: t("Saat dilimi", "Time zone"), type: "select", options: [...new Set([trip.timezone, ...ZONES])].map((z) => ({ value: z, label: z.replaceAll("_", " ") })), half: true }, { name: "budget", label: t("Toplam bütçe", "Total budget"), type: "number", step: 0.01, half: true }, { name: "currency", label: t("Para birimi", "Currency"), type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })), half: true }, { name: "description", label: t("Açıklama", "Description"), type: "textarea" }, { name: "emergency_info", label: t("Acil durum bilgileri", "Emergency information"), type: "textarea", placeholder: t("Yerel acil numarası, en yakın hastane, konsolosluk, otel telefonu", "Local emergency number, nearest hospital, consulate, hotel phone") }]}
          onSubmit={async (v) => { const out = activities.filter((a) => a.day < String(v.start_date) || a.day > String(v.end_date)).length;
            if (out && !(await confirm({ title: t(`${out} aktivite yeni tarihlerin dışında kalıyor`, `${out} activities fall outside the new dates`), body: t("Silinmezler, programda kendi günlerinde durmaya devam ederler.", "They are kept and stay on their own days."), action: t("Yine de kaydet", "Save anyway"), danger: false }))) return;
            if (await act(sb().from("trips").update({ ...v, budget: v.budget ?? 0 }).eq("id", trip.id), ["trips"], t("Kaydedildi", "Saved"))) flushNotifications(); }} />
        <div className="mt-3"><CoverPicker query={chosen[0]?.city ?? trip.name} folder={trip.group_id} onPick={(cover_url, cover_credit) => void act(sb().from("trips").update({ cover_url, cover_credit }).eq("id", trip.id), ["trips"], t("Kapak değişti", "Cover changed"))} trigger={<Button variant="outline"><ImagePlus />{t("Kapak fotoğrafını değiştir", "Change cover photo")}</Button>} /></div></Panel>
        : <p className="text-muted">{t("Tatil bilgilerini tatili oluşturan kişi ve grup yöneticileri değiştirebilir.", "The person who created the trip and group admins can change its details.")}</p>}
      {canEdit && <Panel><h2>{t("Tatili sil", "Delete trip")}</h2><p className="my-2 text-sm text-muted">{t(`Bu tatilde ${activities.length} aktivite ve ${docs.length} belge var.`, `This trip has ${activities.length} activities and ${docs.length} documents.`)}</p><Button variant="danger" onClick={remove}><Trash2 />{t("Tatili sil", "Delete trip")}</Button></Panel>}
    </div>
  );
}
