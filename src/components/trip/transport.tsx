"use client";
import { CarSplit } from "./distribute";
import { ArrowRight, CheckCircle2, ExternalLink, Luggage, Pencil, Plane, Ticket, Trash2 } from "lucide-react";
import { useState } from "react";
import { act } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { TRANSPORTS, options } from "@/lib/labels";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { setPeople, usePassengers, useTransports } from "@/lib/trip-data";
import type { Transport } from "@/lib/types";
import { cn, safeUrl } from "@/lib/utils";
import { EntityForm } from "../entity-form";
import { Button } from "../ui/button";
import { Modal, useConfirm } from "../ui/dialog";
import { Input } from "../ui/input";
import { Badge, Empty, Loading, Menu, Panel, SectionHead } from "../ui/misc";
import { LinkedDocs } from "./documents";

export function Transports() {
  const { trip, people } = useTrip(), { t, l } = useI18n(), { rows, loading } = useTransports(), pax = usePassengers().rows, [edit, setEdit] = useState<Partial<Transport> | null>(null);
  const before = edit?.id ? pax.filter((p) => p.transport_id === edit.id).map((p) => p.traveler_id) : [];
  return (
    <>
      <SectionHead title={t("Ulaşım", "Transport")}><div className="flex flex-wrap gap-2"><CarSplit cars={rows.filter((x) => (x.kind === "car" || x.kind === "rental") && x.status !== "cancelled")} /><Button onClick={() => setEdit({})}>{t("Yolculuk ekle", "Add a journey")}</Button></div></SectionHead>
      {loading ? <Loading /> : !rows.length ? <Empty icon={Plane} title={t("Henüz yolculuk yok", "No journeys yet")} body={t("Uçak, otobüs, tren, feribot, araç ya da transfer ekle.", "Add a flight, bus, train, ferry, car or transfer.")} /> : <div className="grid gap-4">{rows.map((x) => <Card key={x.id} x={x} onEdit={() => setEdit(x)} />)}</div>}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? t("Yolculuğu düzenle", "Edit journey") : t("Yolculuk ekle", "Add a journey")}>{edit && <EntityForm initial={{ kind: "flight", currency: trip.currency, status: "planned", ...edit, depart_at: edit.depart_at?.slice(0, 16) ?? `${trip.start_date}T10:00`, arrive_at: edit.arrive_at?.slice(0, 16) ?? "", passengers: edit.id ? before : people.map((p) => p.id) }} submit={t("Kaydet", "Save")}
        fields={[{ name: "kind", label: t("Araç", "Type"), type: "select", options: options(TRANSPORTS, l), half: true }, { name: "status", label: t("Durum", "Status"), type: "select", options: [{ value: "planned", label: t("Planlandı", "Planned") }, { value: "booked", label: t("Bilet alındı", "Booked") }, { value: "cancelled", label: t("İptal edildi", "Cancelled") }], half: true }, { name: "from_place", label: t("Nereden", "From"), type: "geo", required: true }, { name: "to_place", label: t("Nereye", "To"), type: "geo", required: true }, { name: "depart_at", label: t("Kalkış", "Departure"), hint: t("Kalkış yerinin saatiyle", "Local time there"), type: "datetime-local", half: true }, { name: "arrive_at", label: t("Varış", "Arrival"), hint: t("Varış yerinin saatiyle", "Local time there"), type: "datetime-local", half: true }, { name: "company", label: t("Firma", "Company"), type: "text", half: true }, { name: "ref_no", label: t("Sefer / uçuş / plaka no", "Flight / trip / plate no."), type: "text", half: true, hint: t("Uçuş numarası (ör. TK 1985) girersen canlı uçuş takibi açılır.", "Enter a flight number (e.g. TK 1985) to get live tracking.") }, { name: "reservation_no", label: t("Rezervasyon no", "Reservation no."), type: "text", half: true }, { name: "baggage", label: t("Bagaj hakkı", "Baggage"), type: "text", half: true, placeholder: t("15 kg + el", "15 kg + cabin") }, { name: "price", label: t("Toplam fiyat", "Total price"), type: "money" }, { name: "passengers", label: t("Yolcular", "Passengers"), type: "people", people }, { name: "booking_url", label: t("Rezervasyon bağlantısı", "Booking link"), type: "url", placeholder: "https://" }, { name: "notes", label: t("Notlar", "Notes"), type: "textarea" }]}
        onSubmit={async ({ passengers, ...v }) => { const q = sb().from("transports"), { data, error } = edit.id ? await q.update(v).eq("id", edit.id).select("id").single() : await q.insert({ ...v, trip_id: trip.id }).select("id").single(); if (error) throw new Error(error.message); await setPeople("transport_passengers", "transport_id", data.id, trip.id, before, passengers as string[]); await act(Promise.resolve({ error: null }), ["transports"], t("Kaydedildi", "Saved")); setEdit(null); }} />}</Modal>
    </>
  );
}
function Card({ x, onEdit }: { x: Transport; onEdit: () => void }) {
  const { trip, travelerName } = useTrip(), { t, l, money } = useI18n(), T = TRANSPORTS[x.kind], confirm = useConfirm(), pax = usePassengers().rows.filter((p) => p.transport_id === x.id), [seats, setSeats] = useState(false), f = useFinance(), hasPay = f.payments.some((p) => p.transport_id === x.id);
  // a flight number such as TK 1985 or PC2015 opens live tracking; plates and train numbers do not
  const flight = x.kind === "flight" && x.status !== "cancelled" && /^[A-Z0-9]{2}\s?\d{1,4}[A-Z]?$/i.test(x.ref_no?.trim() ?? "") ? x.ref_no!.replace(/\s/g, "").toUpperCase() : null;
  return (
    <Panel className={cn(x.status === "cancelled" && "opacity-65")}>
      <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-2.5"><T.icon className="size-5 text-accent" /><b>{T[l]}</b><span className="text-muted">{[x.company, x.ref_no].filter(Boolean).join(" ")}</span></div><div className="flex items-center gap-1">{x.status === "booked" ? <Badge tone="good"><CheckCircle2 />{t("Bilet alındı", "Booked")}</Badge> : <Badge tone={x.status === "cancelled" ? "bad" : "plain"}>{x.status === "cancelled" ? t("İptal", "Cancelled") : t("Planlandı", "Planned")}</Badge>}<Menu label={t("Yolculuk işlemleri", "Journey actions")} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: onEdit }, x.status !== "booked" && { label: t("Bilet alındı", "Mark as booked"), icon: CheckCircle2, onSelect: () => void act(sb().from("transports").update({ status: "booked" }).eq("id", x.id), ["transports"]) }, pax.length > 0 && { label: t("Koltuk ve bilet numaraları", "Seats and ticket numbers"), icon: Ticket, onSelect: () => setSeats(true) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t("Yolculuk silinsin mi?", "Delete this journey?"), action: t("Sil", "Delete") })) await act(sb().from("transports").delete().eq("id", x.id), ["transports", "transport_passengers"]); } }]} /></div></div>
      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3"><div>{x.depart_at && <p className="num font-display text-2xl font-bold">{fmt(x.depart_at, "HH:mm", l)}</p>}<p className="font-medium">{x.from_place}</p>{x.depart_at && <p className="text-sm text-muted">{fmt(x.depart_at, "d MMM EEEE", l)}</p>}</div><ArrowRight className="size-5 text-muted" aria-hidden /><div className="text-right">{x.arrive_at && <p className="num font-display text-2xl font-bold">{fmt(x.arrive_at, "HH:mm", l)}</p>}<p className="font-medium">{x.to_place}</p>{x.arrive_at && <p className="text-sm text-muted">{fmt(x.arrive_at, "d MMM EEEE", l)}</p>}</div></div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-3 text-sm">{Number(x.price) > 0 && <span className="num"><b>{money(x.price, x.currency)}</b>{pax.length > 1 && <span className="text-muted">, {t("kişi başı", "each")} {money(x.price / pax.length, x.currency)}</span>}</span>}{x.reservation_no && <span>{t("Rezervasyon", "Reservation")} <b className="num select-all">{x.reservation_no}</b></span>}{x.baggage && <span className="flex items-center gap-1"><Luggage className="size-4 text-muted" />{x.baggage}</span>}{safeUrl(x.booking_url) && <a className="flex items-center gap-1 font-medium text-primary" href={safeUrl(x.booking_url)} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" />{t("Rezervasyon sayfası", "Booking page")}</a>}</div>
      {pax.length > 0 && <p className="mt-2 text-sm text-muted">{pax.map((p) => travelerName(p.traveler_id) + (p.seat ? ` (${p.seat})` : "")).join(", ")}</p>}{x.notes && <p className="mt-2 whitespace-pre-wrap text-sm">{x.notes}</p>}
      {x.status === "booked" && Number(x.price) > 0 && !hasPay && <Button size="sm" className="mt-3" onClick={() => void act(sb().from("payments").insert({ trip_id: trip.id, transport_id: x.id, title: `${T[l]}: ${x.from_place} – ${x.to_place}`.slice(0, 160), payee: x.company, kind: "full", category: "transport", amount: x.price, currency: x.currency }), ["payments"], t("Bütçe bölümüne eklendi", "Added to Money"))}>{t("Ödemelere ekle", "Add to payments")}</Button>}
      {flight && <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-primary/6 p-2.5 text-sm"><Plane className="size-4 text-primary" /><span className="font-medium">{t(`${flight} uçuşunun güncel durumu, kapı ve gecikme bilgisi:`, `Live status, gate and delays for ${flight}:`)}</span>
        <a className="font-semibold text-primary underline-offset-2 hover:underline" href={`https://www.flightaware.com/live/flight/${flight}`} target="_blank" rel="noreferrer">FlightAware</a>
        <a className="font-semibold text-primary underline-offset-2 hover:underline" href={`https://www.google.com/search?q=${flight}+${l === "tr" ? "uçuş+durumu" : "flight+status"}`} target="_blank" rel="noreferrer">Google</a></div>}
      <LinkedDocs link={{ transport_id: x.id }} kind="ticket" title={`${x.from_place} – ${x.to_place}`} />
      <Modal open={seats} onOpenChange={setSeats} title={t("Koltuk ve bilet numaraları", "Seats and ticket numbers")}><ul className="grid gap-3">{pax.map((p) => <li key={p.traveler_id}><p className="mb-1 text-sm font-medium">{travelerName(p.traveler_id)}</p><div className="grid grid-cols-2 gap-2">{(["seat", "ticket_no"] as const).map((k) => <Input key={k} aria-label={k === "seat" ? t("Koltuk", "Seat") : t("Bilet no", "Ticket no.")} placeholder={k === "seat" ? t("Koltuk", "Seat") : t("Bilet no", "Ticket no.")} defaultValue={p[k] ?? ""} onBlur={(e) => { if (e.target.value !== (p[k] ?? "")) void act(sb().from("transport_passengers").update({ [k]: e.target.value || null }).eq("transport_id", x.id).eq("traveler_id", p.traveler_id), ["transport_passengers"], t("Kaydedildi", "Saved")); }} />)}</div></li>)}</ul></Modal>
    </Panel>
  );
}
