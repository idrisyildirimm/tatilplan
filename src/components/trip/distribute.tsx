"use client";
import { Shuffle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { explain, invalidate } from "@/lib/data";
import { allocate, suggestRooms, type Plan } from "@/lib/allocate";
import { useI18n } from "@/lib/i18n";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import type { Hotel, Room, Transport } from "@/lib/types";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";
import { Input } from "../ui/input";

type Bin = { id: string; name: string; capacity: number };
/** Shows a proposed split and writes it only when the person accepts. */
function Proposal({ open, onClose, title, bins, plan, onApply, note, children }: { open: boolean; onClose: () => void; title: string; bins: Bin[]; plan: Plan | null; onApply: () => Promise<void>; note: string; children?: React.ReactNode }) {
  const { t } = useI18n(), { travelerName } = useTrip(), [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onOpenChange={(o) => !o && onClose()} title={title} description={note}>
      {children}
      {plan && <ul className="grid gap-2 sm:grid-cols-2">{bins.map((b) => <li key={b.id} className="rounded-xl border p-3"><span className="flex justify-between gap-2"><b>{b.name}</b><span className="num text-sm text-muted">{plan.put[b.id]?.length ?? 0}/{b.capacity}</span></span><span className="mt-1 block text-sm">{plan.put[b.id]?.map(travelerName).join(", ") || t("Boş", "Empty")}</span></li>)}</ul>}
      {plan && plan.left.length > 0 && <p className="mt-3 text-sm text-warn">{t("Yer kalmadı", "No room left for")}: {plan.left.map(travelerName).join(", ")}</p>}
      <Button className="mt-4 w-full" busy={busy} disabled={!plan} onClick={async () => { setBusy(true); try { await onApply(); onClose(); } catch (e) { toast.error(explain((e as Error).message)); } setBusy(false); }}>{t("Bu dağılımı uygula", "Apply this split")}</Button>
    </Modal>
  );
}

export function RoomSplit({ h, rooms }: { h: Hotel; rooms: Room[] }) {
  const { trip, people } = useTrip(), { t } = useI18n(), [open, setOpen] = useState(false);
  const fresh = !rooms.length, sug = fresh ? suggestRooms(people) : [];
  const bins: Bin[] = fresh ? sug.map((r, i) => ({ id: `new${i}`, name: t(`${i + 1}. oda`, `Room ${i + 1}`), capacity: r.capacity })) : rooms.map((r) => ({ id: r.id, name: r.name, capacity: r.capacity }));
  const plan: Plan | null = !people.length ? null : fresh ? { put: Object.fromEntries(sug.map((r, i) => [`new${i}`, r.ids])), left: [] } : allocate(people, bins);
  async function apply() {
    let ids = bins.map((b) => b.id);
    if (fresh) {
      const { data, error } = await sb().from("rooms").insert(bins.map((b) => ({ trip_id: trip.id, hotel_id: h.id, name: b.name, capacity: b.capacity }))).select("id");
      if (error) throw new Error(error.message); ids = data.map((x) => x.id);
    } else { const { error } = await sb().from("room_guests").delete().in("room_id", ids); if (error) throw new Error(error.message); }
    const rows = bins.flatMap((b, i) => (plan!.put[b.id] ?? []).map((traveler_id) => ({ room_id: ids[i], trip_id: trip.id, traveler_id })));
    if (rows.length) { const { error } = await sb().from("room_guests").insert(rows); if (error) throw new Error(error.message); }
    await invalidate("rooms", "room_guests"); toast.success(t("Odalar dağıtıldı", "Rooms assigned"));
  }
  if (!people.length) return null;
  return <>
    <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Shuffle />{fresh ? t("Oda öner", "Suggest rooms") : t("Odalara dağıt", "Split into rooms")}</Button>
    <Proposal open={open} onClose={() => setOpen(false)} title={t(`${h.name}: oda önerisi`, `${h.name}: room plan`)} bins={bins} plan={plan} onApply={apply}
      note={fresh ? t("Her çift ya da aile bir odada, diğerleri ikişer kişi. Uygularsan odalar oluşturulur, sonra değiştirebilirsin.", "Each couple or family gets a room, others share in twos. Applying creates the rooms; you can change them later.") : t("Çiftler ve aileler bir arada, çocuklar ailesiyle. Uygularsan bu oteldeki mevcut yerleşim değişir.", "Couples and families together, children with their family. Applying replaces the current plan for this hotel.")} />
  </>;
}

export function CarSplit({ cars }: { cars: Transport[] }) {
  const { trip, people } = useTrip(), { t } = useI18n(), [open, setOpen] = useState(false), [seats, setSeats] = useState<Record<string, string>>({});
  const bins: Bin[] = cars.map((c, i) => ({ id: c.id, name: [c.company, c.ref_no].filter(Boolean).join(" ") || t(`${i + 1}. araç`, `Car ${i + 1}`), capacity: Math.max(1, Math.min(9, Number(seats[c.id] ?? 5) || 5)) }));
  const plan = people.length ? allocate(people, bins) : null;
  async function apply() {
    const ids = cars.map((c) => c.id), { error } = await sb().from("transport_passengers").delete().in("transport_id", ids);
    if (error) throw new Error(error.message);
    const rows = bins.flatMap((b) => (plan!.put[b.id] ?? []).map((traveler_id) => ({ transport_id: b.id, trip_id: trip.id, traveler_id })));
    if (rows.length) { const r = await sb().from("transport_passengers").insert(rows); if (r.error) throw new Error(r.error.message); }
    await invalidate("transport_passengers"); toast.success(t("Araçlara dağıtıldı", "Cars assigned"));
  }
  if (!cars.length || !people.length) return null;
  return <>
    <Button variant="outline" onClick={() => setOpen(true)}><Shuffle />{t("Araçlara dağıt", "Split into cars")}</Button>
    <Proposal open={open} onClose={() => setOpen(false)} title={t("Araç dağılımı önerisi", "Car plan")} bins={bins} plan={plan} onApply={apply} note={t("Çiftler ve aileler aynı araçta, çocuklar ailesiyle. Uygularsan bu araçların yolcu listesi değişir.", "Couples and families share a car, children ride with their family. Applying replaces these cars' passenger lists.")}>
      <div className="mb-4 grid gap-2">{cars.map((c, i) => <label key={c.id} className="flex items-center justify-between gap-3 text-sm"><span>{bins[i].name}: {c.from_place} – {c.to_place}</span><span className="flex items-center gap-2"><Input type="number" min={1} max={9} inputMode="numeric" className="num w-20 text-right" value={seats[c.id] ?? "5"} onChange={(e) => setSeats({ ...seats, [c.id]: e.target.value })} aria-label={t("Koltuk sayısı", "Seats")} />{t("koltuk", "seats")}</span></label>)}</div>
    </Proposal>
  </>;
}
