"use client";
import { createContext, useContext, useMemo } from "react";
import { useTable } from "./data";
import { phase, type Phase } from "./dates";
import { useGroup, useMe, type GroupInfo } from "./me";
import { useTick } from "./tick";
import type { Destination, Traveler, Trip } from "./types";

interface TripCtx extends GroupInfo { trip: Trip; phase: Phase; destinations: Destination[]; chosen: Destination[]; people: Traveler[]; canEdit: boolean; center: { lat: number; lng: number } | undefined }
const Ctx = createContext<TripCtx | null>(null);
export const useTrip = () => useContext(Ctx)!;

export function TripProvider({ id, children, loading, missing }: { id: string; children: React.ReactNode; loading: React.ReactNode; missing: React.ReactNode }) {
  const { uid } = useMe();
  useTick(60_000);
  const t = useTable<Trip>("trips", { id }), trip = t.rows[0];
  const g = useGroup(trip?.group_id);
  const { rows: destinations } = useTable<Destination>("trip_destinations", { trip_id: id }, { order: "position" });
  const { rows: parts } = useTable<{ traveler_id: string }>("trip_participants", { trip_id: id });
  const ph = trip ? phase(trip) : "upcoming";
  const v = useMemo<TripCtx | null>(() => {
    if (!trip) return null;
    const ids = new Set(parts.map((p) => p.traveler_id)), chosen = destinations.filter((d) => d.status === "chosen");
    const c = chosen.find((d) => d.lat !== null && d.lng !== null);
    return { ...g, trip, phase: ph, destinations, chosen, people: g.travelers.filter((x) => ids.has(x.id)), canEdit: g.isAdmin || trip.created_by === uid, center: c ? { lat: c.lat!, lng: c.lng! } : undefined };
  }, [trip, g, destinations, parts, ph, uid]);
  if (t.loading) return <>{loading}</>;
  if (!v) return <>{missing}</>;
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
