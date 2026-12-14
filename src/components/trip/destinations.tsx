"use client";
import { ArrowDownUp, CheckCircle2, Pencil, Scale, Trash2, Vote } from "lucide-react";
import { useState } from "react";
import { act } from "@/lib/data";
import { fmtRange } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import type { Destination } from "@/lib/types";
import { CitySearch, type City } from "../city-search";
import { EntityForm } from "../entity-form";
import { PollDialog } from "../polls";
import { Button } from "../ui/button";
import { Modal, useConfirm } from "../ui/dialog";
import { Badge, Empty, Menu, Panel, SectionHead } from "../ui/misc";
import { useWeather, WeatherIcon } from "../weather";

export function Destinations() {
  const { trip, destinations, chosen, people } = useTrip(), { t } = useI18n(), [edit, setEdit] = useState<Destination | null>(null), [poll, setPoll] = useState(false);
  const cand = destinations.filter((d) => d.status === "candidate"), cols = [...chosen, ...cand];
  const add = (c: City, status: Destination["status"]) => act(sb().from("trip_destinations").insert({ trip_id: trip.id, city: c.city, country: c.country, country_code: c.country_code ?? null, lat: c.lat, lng: c.lng, status, position: destinations.length }), ["trip_destinations"], t(`${c.city} eklendi`, `${c.city} added`));
  return (
    <>
      <SectionHead title={t("Şehirler ve alternatifler", "Destinations and alternatives")}>{cols.length > 1 && <Button variant="outline" onClick={() => setPoll(true)}><Vote />{t("Oylamaya sun", "Put to a vote")}</Button>}</SectionHead>
      <div className="mb-6 grid gap-4 sm:grid-cols-2"><div><p className="mb-1.5 text-sm font-medium">{t("Rotaya şehir ekle", "Add a city to the route")}</p><CitySearch label={t("Rotaya şehir ekle", "Add a city to the route")} onPick={(c) => void add(c, "chosen")} /></div><div><p className="mb-1.5 text-sm font-medium">{t("Alternatif olarak ekle", "Add as an alternative")}</p><CitySearch label={t("Alternatif olarak ekle", "Add as an alternative")} onPick={(c) => void add(c, "candidate")} /></div></div>
      {!cols.length ? <Empty icon={Scale} title={t("Henüz şehir yok", "No destinations yet")} body={t("Kararsızsanız birkaç alternatif ekleyin, maliyet ve havayı yan yana görün.", "Undecided? Add a few alternatives and compare cost and weather.")} /> : <div className="grid gap-4 md:grid-cols-2">{cols.map((d) => <Card key={d.id} d={d} onEdit={() => setEdit(d)} />)}</div>}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.city ?? ""}>{edit && <EntityForm initial={{ ...edit, est_cost: edit.est_cost ?? "" }} submit={t("Kaydet", "Save")} validate={(v) => (v.arrive_on && v.leave_on && String(v.leave_on) < String(v.arrive_on) ? { leave_on: t("Varıştan önce olamaz.", "Cannot be before arrival.") } : null)}
        fields={[{ name: "city", label: t("Şehir", "City"), type: "text", required: true, half: true }, { name: "country", label: t("Ülke", "Country"), type: "text", half: true }, { name: "arrive_on", label: t("Varış", "Arrival"), type: "date", half: true }, { name: "leave_on", label: t("Ayrılış", "Departure"), type: "date", half: true }, { name: "est_cost", label: t(`Kişi başı tahmini maliyet (${trip.currency})`, `Estimated cost per person (${trip.currency})`), type: "number", step: 0.01 }, { name: "pros", label: t("Artıları", "Pros"), type: "textarea" }, { name: "cons", label: t("Eksileri", "Cons"), type: "textarea" }]}
        onSubmit={async (v) => { if (await act(sb().from("trip_destinations").update(v).eq("id", edit.id), ["trip_destinations"], t("Kaydedildi", "Saved"))) setEdit(null); }} />}</Modal>
      {poll && <PollDialog open onOpenChange={setPoll} groupId={trip.group_id} tripId={trip.id} initial={{ kind: "destination", question: t("Nereye gidelim?", "Where should we go?"), options: cols.map((d) => ({ label: [d.city, d.country].filter(Boolean).join(", "), detail: d.est_cost ? `${d.est_cost} ${trip.currency}` : "", ref_id: d.id })) }} />}
      <p className="mt-4 text-[13px] text-muted">{t(`Maliyetler grubun kendi tahminleridir. ${people.length} kişi üzerinden toplam gösterilir.`, `Costs are the group's own estimates. Totals are for ${people.length} people.`)}</p>
    </>
  );
}
function Card({ d, onEdit }: { d: Destination; onEdit: () => void }) {
  const { trip, people } = useTrip(), { t, l, money } = useI18n(), confirm = useConfirm(), from = d.arrive_on ?? trip.start_date, to = d.leave_on ?? trip.end_date, { data: w } = useWeather(d, from, to);
  const avg = w?.days.length ? Math.round(w.days.reduce((s, x) => s + (x.max ?? 0), 0) / w.days.length) : null;
  return (
    <Panel>
      <div className="flex items-start justify-between gap-3"><div><h3 className="text-lg">{d.city}</h3><p className="text-sm text-muted">{d.country}{d.arrive_on && d.leave_on && `, ${fmtRange(d.arrive_on, d.leave_on, l)}`}</p></div><div className="flex items-center gap-1">{d.status === "chosen" ? <Badge tone="good"><CheckCircle2 />{t("Rotada", "On the route")}</Badge> : <Badge>{t("Alternatif", "Alternative")}</Badge>}
        <Menu label={t(`${d.city} için işlemler`, `Actions for ${d.city}`)} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: onEdit }, { label: d.status === "chosen" ? t("Alternatife taşı", "Move to alternatives") : t("Rotaya al", "Move to the route"), icon: ArrowDownUp, onSelect: () => void act(sb().from("trip_destinations").update({ status: d.status === "chosen" ? "candidate" : "chosen" }).eq("id", d.id), ["trip_destinations"]) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t(`${d.city} silinsin mi?`, `Delete ${d.city}?`), action: t("Sil", "Delete") })) await act(sb().from("trip_destinations").delete().eq("id", d.id), ["trip_destinations"]); } }]} /></div></div>
      <dl className="mt-4 grid grid-cols-2 gap-3"><div><dt className="text-[13px] text-muted">{t("Kişi başı tahmin", "Estimate per person")}</dt><dd className="num font-display text-xl font-semibold">{d.est_cost ? money(d.est_cost, trip.currency) : "-"}</dd>{d.est_cost ? <dd className="num text-[13px] text-muted">{t("Toplam", "Total")} {money(d.est_cost * people.length, trip.currency)}</dd> : <dd><button onClick={onEdit} className="text-sm font-medium text-primary">{t("Tahmin ekle", "Add an estimate")}</button></dd>}</div>
        <div><dt className="text-[13px] text-muted">{w?.kind === "forecast" ? t("Beklenen gündüz", "Expected daytime") : t(`Gündüz, ${w?.year ?? ""} ölçümü`, `Daytime, measured ${w?.year ?? ""}`)}</dt><dd className="flex items-center gap-2 font-display text-xl font-semibold">{avg !== null && w ? <><WeatherIcon code={w.days[0].code} className="size-5 text-primary" />{avg}°</> : "-"}</dd></div></dl>
      {d.pros && <p className="mt-3 whitespace-pre-wrap border-l-3 border-good pl-3 text-sm">{d.pros}</p>}{d.cons && <p className="mt-2 whitespace-pre-wrap border-l-3 border-bad pl-3 text-sm">{d.cons}</p>}
    </Panel>
  );
}
