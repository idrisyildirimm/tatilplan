"use client";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { useTrip } from "@/lib/trip";
import { useActivities, useHotels, usePlaces } from "@/lib/trip-data";
import { fmt } from "@/lib/dates";
import { Chat, type Ref } from "../group/talk";
import { SectionHead } from "../ui/misc";

/** The trip's own conversation. Messages can answer a plan, an expense, a hotel or a place, and link back to it. */
export function TripChat() {
  const g = useTrip(), { trip } = g, { t, l, money } = useI18n(), { activities } = useActivities(), hotels = useHotels().rows, places = usePlaces().rows, f = useFinance(), asked = useSearchParams().get("ref");
  const refs = useMemo<Ref[]>(() => [
    ...activities.map((a) => ({ kind: "activity" as const, id: a.id, label: `${a.title}, ${fmt(a.day, "d MMM", l)}${a.start_time ? ` ${a.start_time.slice(0, 5)}` : ""}` })),
    ...f.common.map((e) => ({ kind: "expense" as const, id: e.id, label: `${e.title}, ${money(Number(e.amount), e.currency)}` })),
    ...hotels.map((h) => ({ kind: "hotel" as const, id: h.id, label: h.name })),
    ...places.map((p) => ({ kind: "place" as const, id: p.id, label: p.name })),
  ], [activities, f.common, hotels, places, l, money]);
  const start = asked ? refs.find((r) => `${r.kind}:${r.id}` === asked) ?? null : null;
  const base = `/app/trips/${trip.id}`, day = (id: string) => activities.find((a) => a.id === id)?.day;
  const linkTo = (r: Ref) => r.kind === "activity" ? `${base}/program${day(r.id) ? `?day=${day(r.id)}` : ""}` : r.kind === "expense" ? `${base}/finance` : r.kind === "hotel" ? `${base}/hotels` : `${base}/places`;
  return (
    <>
      <SectionHead title={t("Tatil sohbeti", "Trip chat")} />
      <p className="-mt-3 mb-4 text-sm text-muted">{t("Yalnızca bu tatildekiler görür. Bir plana ya da harcamaya yanıt vermek için mesaj kutusunun yanındaki bağlantı düğmesine dokun.", "Only people on this trip see it. Tap the link button next to the box to reply to a plan or an expense.")}</p>
      <Chat key={start ? `${start.kind}${start.id}` : "chat"} g={g} tripId={trip.id} refs={refs} linkTo={linkTo} start={start} />
    </>
  );
}
