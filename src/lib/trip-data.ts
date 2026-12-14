"use client";
import { useMemo } from "react";
import { act, useTable } from "./data";
import { zonedNow } from "./dates";
import type { Finance } from "./finance";
import { readiness } from "./readiness";
import { sb } from "./supabase/client";
import { useTrip } from "./trip";
import { useI18n } from "./i18n";
import type { Activity, ActivityParticipant, Doc, Hotel, Passenger, Place, Room, RoomGuest, Task, Transport } from "./types";

export const byTime = (a: Activity, b: Activity) => a.day.localeCompare(b.day) || (a.start_time ?? "99").localeCompare(b.start_time ?? "99") || a.position - b.position;
export function useActivities() {
  const { trip } = useTrip(), a = useTable<Activity>("activities", { trip_id: trip.id }), p = useTable<ActivityParticipant>("activity_participants", { trip_id: trip.id });
  return useMemo(() => ({ activities: [...a.rows].sort(byTime), participants: p.rows, loading: a.loading, who: (id: string) => p.rows.filter((x) => x.activity_id === id).map((x) => x.traveler_id) }), [a.rows, a.loading, p.rows]);
}
export const useHotels = () => { const { trip } = useTrip(); return useTable<Hotel>("hotels", { trip_id: trip.id }, { order: "check_in" }); };
export const useTransports = () => { const { trip } = useTrip(); return useTable<Transport>("transports", { trip_id: trip.id }, { order: "depart_at" }); };
export const usePassengers = () => { const { trip } = useTrip(); return useTable<Passenger>("transport_passengers", { trip_id: trip.id }); };
export const useRooms = () => { const { trip } = useTrip(); return { rooms: useTable<Room>("rooms", { trip_id: trip.id }, { order: "created_at" }).rows, guests: useTable<RoomGuest>("room_guests", { trip_id: trip.id }).rows }; };
export const usePlaces = () => { const { trip } = useTrip(); return useTable<Place>("places", { trip_id: trip.id }, { order: "created_at", desc: true }); };
export const useTasks = () => { const { trip } = useTrip(); return useTable<Task>("tasks", { trip_id: trip.id }, { order: "created_at" }); };
export const useDocs = () => { const { trip } = useTrip(); return useTable<Doc>("documents", { trip_id: trip.id }, { select: "*, document_shares(user_id)", order: "created_at", desc: true, also: ["document_shares"] }); };

export function useReadiness(f: Pick<Finance, "payments">) {
  const { trip, people, destinations } = useTrip(), { l } = useI18n(), { activities, participants, loading } = useActivities(), hotels = useHotels().rows, transports = useTransports().rows, docs = useDocs().rows, tasks = useTasks().rows, { guests } = useRooms();
  const today = zonedNow(trip.timezone).day;
  return useMemo(() => (loading ? [] : readiness({ trip, today, people, destinations, hotels, transports, docs, activities, participants, tasks, guests, overdue: f.payments.filter((p) => p.state === "overdue") }, l)), [loading, trip, today, people, destinations, hotels, transports, docs, activities, participants, tasks, guests, f.payments, l]);
}
/** Replace the people linked to a record (activity, transport, room). */
export async function setPeople(table: "activity_participants" | "transport_passengers" | "room_guests" | "trip_participants", key: string, id: string, tripId: string, before: string[], after: string[]) {
  const gone = before.filter((x) => !after.includes(x)), fresh = after.filter((x) => !before.includes(x));
  if (gone.length && !(await act(sb().from(table).delete().eq(key, id).in("traveler_id", gone)))) return false;
  if (fresh.length && !(await act(sb().from(table).insert(fresh.map((traveler_id) => ({ trip_id: tripId, [key]: id, traveler_id })))))) return false;
  return act(Promise.resolve({ error: null }), [table]);
}
