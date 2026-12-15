"use client";
import { addDays, differenceInCalendarDays, formatISO, parseISO } from "date-fns";
import { CopyPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { explain, invalidate } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useGroups } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";
import { Field, Input, Select } from "../ui/input";

/** Starts a new trip from this one's plan: cities, programme on shifted days, places, budget lines and shared tasks. */
export function CopyTrip() {
  const { trip } = useTrip(), { t, l } = useI18n(), groups = useGroups().rows, router = useRouter();
  const [open, setOpen] = useState(false), [name, setName] = useState(""), [start, setStart] = useState(""), [gid, setGid] = useState(trip.group_id), [busy, setBusy] = useState(false);
  const len = differenceInCalendarDays(parseISO(trip.end_date), parseISO(trip.start_date)), end = start ? formatISO(addDays(parseISO(start), len), { representation: "date" }) : "";
  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!start) return;
    setBusy(true);
    const { data, error } = await sb().rpc("copy_trip", { src: trip.id, target_group: gid, new_start: start, new_name: name.trim() || t(`${trip.name} (kopya)`, `${trip.name} (copy)`) });
    setBusy(false);
    if (error) { toast.error(explain(error.message)); return; }
    await invalidate("trips"); toast.success(t("Yeni tatil hazır", "The new trip is ready")); setOpen(false); router.push(`/app/trips/${data}`);
  }
  return (
    <>
      <Button variant="outline" onClick={() => { setName(t(`${trip.name} (kopya)`, `${trip.name} (copy)`)); setOpen(true); }}><CopyPlus />{t("Şablon olarak kopyala", "Copy as a template")}</Button>
      <Modal open={open} onOpenChange={setOpen} title={t("Bu tatili şablon olarak kopyala", "Copy this trip as a template")} description={t("Şehirler, program (günleri yeni tarihlere kayar), mekânlar, bütçe kalemleri ve ortak yapılacaklar kopyalanır. Oteller, biletler, harcamalar, belgeler ve fotoğraflar kopyalanmaz.", "Cities, the programme (moved to the new dates), places, budget lines and shared tasks are copied. Hotels, tickets, expenses, documents and photos are not.")}>
        <form onSubmit={go} className="grid gap-4">
          <Field label={t("Yeni tatilin adı", "Name of the new trip")}>{(a) => <Input {...a} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label={t("Başlangıç tarihi", "Start date")} hint={end ? t(`Bitiş: ${fmt(end, "d MMMM yyyy", l)} (${len + 1} gün)`, `Ends ${fmt(end, "d MMMM yyyy", l)} (${len + 1} days)`) : undefined}>{(a) => <Input {...a} type="date" required value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
          {groups.length > 1 && <Field label={t("Hangi grup için?", "For which group?")} hint={gid !== trip.group_id ? t("O grubun bütün yolcuları katılımcı olarak eklenir.", "Everyone in that group is added as a traveller.") : undefined}>{(a) => <Select {...a} value={gid} onChange={(e) => setGid(e.target.value)}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select>}</Field>}
          <Button type="submit" busy={busy} disabled={!start}>{t("Kopyala ve aç", "Copy and open")}</Button>
        </form>
      </Modal>
    </>
  );
}
