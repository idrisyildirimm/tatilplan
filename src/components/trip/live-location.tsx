"use client";
import { formatDistanceToNowStrict } from "date-fns";
import { enUS, tr } from "date-fns/locale";
import { LocateFixed, Radio, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { explain, invalidate, useTable } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";

export interface LiveLocation { trip_id: string; user_id: string; lat: number; lng: number; accuracy: number | null; updated_at: string; until: string }

// Which trip this device is sharing for, and until when. Kept on the device so it survives page changes and reloads.
const KEY = "tc:share", listeners = new Set<() => void>();
type Share = { trip: string; until: number } | null;
function read(): Share { try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Share; return s && s.until > Date.now() ? s : null; } catch { return null; } }
let cached: Share = null, raw: string | null = null;
function snapshot(): Share { const r = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY); if (r !== raw) { raw = r; cached = read(); } return cached && cached.until > Date.now() ? cached : null; }
function set(s: Share) { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); listeners.forEach((f) => f()); }
const subscribe = (f: () => void) => { listeners.add(f); window.addEventListener("storage", f); return () => { listeners.delete(f); window.removeEventListener("storage", f); }; };
export const useShare = () => useSyncExternalStore(subscribe, snapshot, () => null);

export function useLiveLocations() {
  const { trip } = useTrip(), rows = useTable<LiveLocation>("live_locations", { trip_id: trip.id }).rows, [now, setNow] = useState(() => Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(i); }, []);
  return rows.filter((x) => Date.parse(x.until) > now); // others' expired rows are hidden by the database already; this hides your own
}

/** Mounted once per trip page: while sharing is on, sends this phone's position at most every 30 seconds or 40 metres. */
export function LocationSharer() {
  const { trip } = useTrip(), share = useShare(), on = share?.trip === trip.id;
  useEffect(() => {
    if (!on || !("geolocation" in navigator)) return;
    let last: { at: number; lat: number; lng: number } | null = null;
    const send = (p: GeolocationPosition) => {
      const { latitude: lat, longitude: lng, accuracy } = p.coords, now = Date.now();
      if (last && now - last.at < 30_000 && Math.hypot((lat - last.lat) * 111_000, (lng - last.lng) * 111_000 * Math.cos((lat * Math.PI) / 180)) < 40) return;
      last = { at: now, lat, lng };
      void sb().from("live_locations").upsert({ trip_id: trip.id, lat, lng, accuracy: Math.round(accuracy), until: new Date(share!.until).toISOString() }).then(({ error }) => { if (error) console.warn("[location]", error.message); });
    };
    const id = navigator.geolocation.watchPosition(send, (e) => { if (e.code === e.PERMISSION_DENIED) { set(null); toast.error("Konum izni kapalı. Paylaşım durduruldu."); } }, { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 });
    const end = setTimeout(() => set(null), Math.max(0, share!.until - Date.now()));
    return () => { navigator.geolocation.clearWatch(id); clearTimeout(end); };
  }, [on, share?.until, trip.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** The control on the map: start for a while, or stop. Stopping deletes the shared position at once. */
export function ShareControl() {
  const { trip, userName } = useTrip(), { uid } = useMe(), { t, l } = useI18n(), share = useShare(), on = share?.trip === trip.id, [ask, setAsk] = useState(false), [busy, setBusy] = useState(false);
  const live = useLiveLocations(), others = live.filter((x) => x.user_id !== uid);
  async function start(hours: number) {
    if (!("geolocation" in navigator)) { toast.error(t("Bu tarayıcı konum vermiyor.", "This browser cannot share location.")); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(async (p) => {
      const until = Date.now() + hours * 3600_000;
      const { error } = await sb().from("live_locations").upsert({ trip_id: trip.id, lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), until: new Date(until).toISOString() });
      setBusy(false);
      if (error) { toast.error(explain(error.message)); return; }
      set({ trip: trip.id, until }); setAsk(false); await invalidate("live_locations");
      toast.success(t(`Konumun ${hours} saat boyunca grupla paylaşılıyor`, `Sharing your location with the group for ${hours} h`));
    }, (e) => { setBusy(false); toast.error(e.code === e.PERMISSION_DENIED ? t("Konum izni verilmedi. Telefonun ayarlarından bu uygulamaya konum izni ver.", "Location permission was denied. Allow it in your phone settings.") : t("Konum alınamadı, açık bir alanda tekrar dene.", "Could not get your location. Try again outdoors.")); }, { enableHighAccuracy: true, timeout: 20_000 });
  }
  async function stop() { set(null); await sb().from("live_locations").delete().eq("trip_id", trip.id).eq("user_id", uid); await invalidate("live_locations"); toast.success(t("Konum paylaşımı durdu", "Location sharing stopped")); }
  const ago = (s: string) => formatDistanceToNowStrict(new Date(s), { locale: l === "tr" ? tr : enUS, addSuffix: true });
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {on ? <Button size="sm" variant="outline" onClick={() => void stop()} className="border-good/50 text-good"><Radio className="animate-pulse" />{t(`Konumun paylaşılıyor, ${new Date(share!.until).toLocaleTimeString(l, { hour: "2-digit", minute: "2-digit" })}'e kadar`, `Sharing until ${new Date(share!.until).toLocaleTimeString(l, { hour: "2-digit", minute: "2-digit" })}`)}<X /></Button>
        : <Button size="sm" variant="outline" onClick={() => setAsk(true)}><LocateFixed />{t("Konumumu grupla paylaş", "Share my location")}</Button>}
      {others.length > 0 && <p className="text-[13px] text-muted">{others.map((x) => `${userName(x.user_id).split(" ")[0]} (${ago(x.updated_at)})`).join(", ")}</p>}
      <Modal open={ask} onOpenChange={setAsk} title={t("Konumunu paylaş", "Share your location")} description={t("Yalnızca bu tatilin grubu görür. Uygulama açıkken güncellenir, süre dolunca ya da durdurunca silinir.", "Only this trip's group sees it. It updates while the app is open and is deleted when time is up or you stop.")}>
        <div className="grid gap-2">{[1, 3, 8].map((h) => <Button key={h} variant="outline" busy={busy} onClick={() => void start(h)}>{t(`${h} saat`, `${h} ${h === 1 ? "hour" : "hours"}`)}</Button>)}</div>
      </Modal>
    </div>
  );
}
