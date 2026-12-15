"use client";
import { ChevronLeft, ChevronRight, Pause, Play, Share2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { fmt, haversine, nights } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { EXPENSE_CATS } from "@/lib/labels";
import { useTrip } from "@/lib/trip";
import { useActivities, usePlaces } from "@/lib/trip-data";
import type { Memory, Review } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Stamp } from "../cover";

type Slide = { key: string; tone: string; body: React.ReactNode; photo?: string };
/**
 * The trip told back in full-screen slides, from what the group recorded: days, plans, kilometres between located plans,
 * shared spending, photos and reviews. Tap the sides to move, hold to pause.
 */
export function Story({ open, onClose, memories, urls, reviews }: { open: boolean; onClose: () => void; memories: Memory[]; urls: Record<string, string>; reviews: Review[] }) {
  const { trip, people, chosen } = useTrip(), { t, l, money } = useI18n(), f = useFinance(), { activities } = useActivities(), places = usePlaces().rows, calm = useReducedMotion();
  const [i, setI] = useState(0), [paused, setPaused] = useState(false);
  const slides = useMemo<Slide[]>(() => {
    const days = nights(trip.start_date, trip.end_date) + 1, cities = chosen.map((c) => c.city), visited = places.filter((p) => p.visited);
    // kilometres walked or driven between consecutive plans that have a location, day by day
    let km = 0;
    for (let k = 1; k < activities.length; k++) { const a = activities[k - 1], b = activities[k]; if (a.day === b.day && a.lat && a.lng && b.lat && b.lng) km += haversine({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }); }
    const top = Object.entries(f.byCat).sort((a, b) => b[1] - a[1])[0], photos = memories.filter((m) => m.kind === "image" && urls[m.path]).slice(0, 8);
    const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
    const best = [...new Set(activities.map((a) => a.day))].slice(0, 6).map((d) => ({ d, list: activities.filter((a) => a.day === d).slice(0, 2).map((a) => a.title) }));
    const big = (n: React.ReactNode, label: string) => <div><p className="num font-display text-5xl font-extrabold leading-none text-white sm:text-6xl">{n}</p><p className="mt-1 text-sm font-semibold uppercase tracking-wide text-white/75">{label}</p></div>;
    const out: Slide[] = [
      { key: "cover", tone: "from-[#0b4f6c] via-[#0e7490] to-[#f59e0b]", body: <div className="grid h-full content-end gap-3"><Stamp ring={cities[0] ?? trip.name} top={fmt(trip.start_date, "MMM yyyy", l)} big={`${days}`} className="size-28 text-white" /><h2 className="font-display text-4xl font-extrabold leading-tight text-white sm:text-5xl">{trip.name}</h2><p className="text-lg text-white/85">{[cities.join(", "), `${fmt(trip.start_date, "d MMM", l)} – ${fmt(trip.end_date, "d MMM yyyy", l)}`].filter(Boolean).join(" · ")}</p></div> },
      { key: "numbers", tone: "from-[#1e1b4b] via-[#4338ca] to-[#0ea5e9]", body: <div className="grid h-full content-center gap-8"><p className="text-xl font-semibold text-white/90">{t("Rakamlarla tatiliniz", "Your trip in numbers")}</p><div className="grid grid-cols-2 gap-x-6 gap-y-8">{big(days, t("gün", "days"))}{people.length > 0 && big(people.length, t("kişi", "people"))}{activities.length > 0 && big(activities.length, t("plan", "plans"))}{(visited.length || places.length) > 0 && big(visited.length || places.length, visited.length ? t("gidilen yer", "places visited") : t("kaydedilen yer", "places saved"))}{km >= 1 && big(Math.round(km), t("km plandan plana", "km between plans"))}{memories.length > 0 && big(memories.length, t("anı", "memories"))}</div></div> },
    ];
    if (f.spent > 0) out.push({ key: "money", tone: "from-[#064e3b] via-[#059669] to-[#a3e635]", body: <div className="grid h-full content-center gap-8"><p className="text-xl font-semibold text-white/90">{t("Ortak harcamalar", "Shared spending")}</p>{big(money(f.spent, trip.currency), t("toplam", "in total"))}{people.length > 1 && big(money(f.perHead, trip.currency), t("kişi başı", "per person"))}{top && <p className="text-lg text-white/90">{t(`En çok ${EXPENSE_CATS[top[0]]?.tr.toLocaleLowerCase("tr") ?? "diğer"} için harcandı: ${money(top[1], trip.currency)}.`, `Most went on ${EXPENSE_CATS[top[0]]?.en.toLowerCase() ?? "other"}: ${money(top[1], trip.currency)}.`)}</p>}</div> });
    if (best.length) out.push({ key: "days", tone: "from-[#7c2d12] via-[#ea580c] to-[#fbbf24]", body: <div className="grid h-full content-center gap-5"><p className="text-xl font-semibold text-white/90">{t("Gün gün", "Day by day")}</p><ol className="grid gap-3">{best.map((x) => <li key={x.d} className="flex gap-3"><span className="num w-16 shrink-0 font-display text-lg font-bold text-white">{fmt(x.d, "d MMM", l)}</span><span className="text-white/90">{x.list.join(", ")}</span></li>)}</ol></div> });
    for (const p of photos) out.push({ key: p.id, tone: "from-black to-black", photo: urls[p.path], body: <div className="grid h-full content-end">{(p.caption || p.taken_on) && <p className="rounded-xl bg-black/45 p-3 text-white backdrop-blur-sm">{p.caption}{p.caption && p.taken_on ? " · " : ""}{p.taken_on && fmt(p.taken_on, "d MMMM", l)}</p>}</div> });
    out.push({ key: "end", tone: "from-[#831843] via-[#db2777] to-[#fb923c]", body: <div className="grid h-full content-center gap-5 text-center">{avg > 0 && <p className="font-display text-6xl font-extrabold text-white">{avg.toFixed(1)}<span className="text-3xl text-white/70"> / 5</span></p>}<p className="font-display text-3xl font-bold text-white">{avg >= 4 ? t("Bir dahakine yine birlikte!", "Same crew next time!") : t("Sıradaki tatilde görüşürüz.", "See you on the next trip.")}</p>{reviews.length > 0 && <p className="text-white/80">{t(`${reviews.length} kişi yorum yazdı`, `${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`)}</p>}</div> });
    return out;
  }, [trip, people, chosen, places, activities, f, memories, urls, reviews, t, l, money]);
  const n = slides.length, go = useCallback((d: number) => setI((x) => { const y = x + d; if (y >= n) { onClose(); return 0; } return Math.max(0, y); }), [n, onClose]);
  useEffect(() => { if (!open || paused) return; const h = setTimeout(() => go(1), slides[i]?.photo ? 4500 : 5500); return () => clearTimeout(h); }, [open, paused, i, go, slides]);
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") onClose(); else if (e.key === " ") setPaused((p) => !p); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [open, go, onClose]);
  if (!open) return null;
  const s = slides[Math.min(i, n - 1)];
  async function share() {
    const text = t(`${trip.name}: ${nights(trip.start_date, trip.end_date) + 1} gün, ${people.length} kişi, ${activities.length} plan. TATİLPLANLA ile planlandı.`, `${trip.name}: ${nights(trip.start_date, trip.end_date) + 1} days, ${people.length} people, ${activities.length} plans. Planned with TATİLPLANLA.`);
    try { if (navigator.share) await navigator.share({ title: trip.name, text }); else { await navigator.clipboard.writeText(text); toast.success(t("Özet kopyalandı", "Summary copied")); } } catch { /* closed the share sheet */ }
  }
  // portalled: a transformed or blurred ancestor would otherwise trap a fixed overlay inside it
  return createPortal(
    <div role="dialog" aria-modal aria-label={t("Tatil hikâyesi", "Trip story")} className="fixed inset-0 z-[80] grid place-items-center bg-black/85 backdrop-blur-sm">
      <div className={cn("relative h-dvh w-full overflow-hidden bg-linear-to-br sm:h-[min(52rem,92dvh)] sm:max-w-md sm:rounded-[2rem]", s.tone)}>
        {s.photo && <img src={s.photo} alt="" className="absolute inset-0 size-full object-cover" />}
        <div className="absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex gap-1">{slides.map((x, k) => <span key={x.key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"><span className={cn("block h-full bg-white", k < i ? "w-full" : k > i ? "w-0" : calm ? "w-full" : cn("w-0 animate-[grow_var(--d)_linear_forwards]", paused && "[animation-play-state:paused]"))} style={{ ["--d" as string]: s.photo ? "4.5s" : "5.5s" }} /></span>)}</div>
        <div className="absolute right-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+0.75rem)] z-30 flex gap-1">
          <button onClick={() => setPaused((p) => !p)} aria-label={paused ? t("Oynat", "Play") : t("Duraklat", "Pause")} className="grid size-10 place-items-center rounded-full bg-black/30 text-white">{paused ? <Play className="size-5" /> : <Pause className="size-5" />}</button>
          <button onClick={() => void share()} aria-label={t("Paylaş", "Share")} className="grid size-10 place-items-center rounded-full bg-black/30 text-white"><Share2 className="size-5" /></button>
          <button onClick={onClose} aria-label={t("Kapat", "Close")} className="grid size-10 place-items-center rounded-full bg-black/30 text-white"><X className="size-5" /></button>
        </div>
        <div key={s.key} className={cn("pointer-events-none relative z-10 h-full px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-24", !calm && "page-in")}>{s.body}</div>
        <button aria-label={t("Önceki", "Previous")} onClick={() => go(-1)} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} className="absolute inset-y-0 left-0 z-10 w-1/3"><ChevronLeft className="sr-only" /></button>
        <button aria-label={t("Sonraki", "Next")} onClick={() => go(1)} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} className="absolute inset-y-0 right-0 z-10 w-1/3"><ChevronRight className="sr-only" /></button>
      </div>
    </div>, document.body,
  );
}
