"use client";
import { CloudOff, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { fmt } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { flushOutbox, usePending } from "@/lib/outbox";
import { useTrip } from "@/lib/trip";
import { useActivities, useDocs, useHotels, usePassengers, usePlaces, useRooms, useTasks, useTransports } from "@/lib/trip-data";
import { useOnline } from "../app-shell";
import { useOfflineDocs } from "./documents";
import { useSections } from "./shell";

/** Loads every part of the trip once, so the programme, hotels, tickets and booking numbers are on the phone when the signal drops. */
function Warm() {
  const { trip } = useTrip(), sections = useSections();
  useActivities(); useHotels(); useTransports(); usePassengers(); useRooms(); usePlaces(); useTasks(); useDocs(); useFinance(); useOfflineDocs();
  useEffect(() => {
    // fetch each page of the trip once per session; the service worker keeps the last good copy of every /app page
    const k = `tc:warm:${trip.id}`;
    if (sessionStorage.getItem(k) || !navigator.onLine) return;
    let stop = false;
    void (async () => {
      for (const s of sections) { if (stop || !navigator.onLine) return; await fetch(`/app/trips/${trip.id}${s.id ? `/${s.id}` : ""}`, { credentials: "same-origin" }).catch(() => {}); }
      sessionStorage.setItem(k, "1"); localStorage.setItem(`tc:ready:${trip.id}`, new Date().toISOString());
    })();
    return () => { stop = true; };
  }, [trip.id, sections]);
  return null;
}

/** Mounted on every trip page: warms the offline copy after the page settles, shows the offline state and sends expenses saved offline. */
export function Offline() {
  const { trip, phase } = useTrip(), { t, l } = useI18n(), online = useOnline(), pending = usePending(trip.id), [warm, setWarm] = useState(false);
  useEffect(() => {
    if (phase === "past") return;
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }, go = () => setWarm(true);
    const id = setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(go, { timeout: 8000 }) : go()), 3000);
    return () => clearTimeout(id);
  }, [phase]);
  useEffect(() => { if (online) void flushOutbox(); }, [online]);
  const [ready] = useState(() => (typeof localStorage === "undefined" ? null : localStorage.getItem(`tc:ready:${trip.id}`)));
  return (
    <>
      {warm && online && <Warm />}
      {!online && <div role="status" className="mb-4 flex items-start gap-3 rounded-panel border border-warn/40 bg-warn/10 p-3 text-sm"><CloudOff className="mt-0.5 size-5 shrink-0 text-warn" /><p><b>{t("Çevrimdışısın.", "You are offline.")}</b> {t("Bu tatilin telefona kaydedilen hali gösteriliyor", "Showing the copy saved on this phone")}{ready ? t(` (${fmt(ready, "d MMM HH:mm", l)})`, ` (${fmt(ready, "d MMM HH:mm", l)})`) : ""}. {t("Program, oteller, biletler ve rezervasyon numaraları açılır; eklediğin harcamalar bağlantı gelince kaydedilir.", "The programme, hotels, tickets and booking numbers open; expenses you add are saved when you are back online.")}</p></div>}
      {pending.length > 0 && <div role="status" className="mb-4 flex items-center gap-3 rounded-panel border bg-surface p-3 text-sm"><RefreshCw className={online ? "size-5 shrink-0 animate-spin text-primary" : "size-5 shrink-0 text-muted"} /><p className="flex-1">{t(`${pending.length} harcama gönderilmeyi bekliyor`, `${pending.length} expense(s) waiting to be sent`)}: {pending.map((x) => x.title).join(", ")}</p>{online && <button onClick={() => void flushOutbox()} className="font-semibold text-primary">{t("Şimdi gönder", "Send now")}</button>}</div>}
    </>
  );
}
