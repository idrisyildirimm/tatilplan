"use client";
import { LayoutGroup, motion, useInView, useReducedMotion } from "framer-motion";
import { CalendarCheck, Check, Hotel, MapPin, RotateCcw, Wallet } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Avatar } from "./ui/misc";

/* Decorative scenes for the front page. The text beside each one says the same thing, so they are hidden from screen readers. */
export const CREW = ["Deniz", "Ece", "Mert", "Selin"];

/** Counts up to `last`, one step at a time. The first render is always 0, as on the server; reduced motion jumps to the end. */
function useSteps(last: number, first: number, gap: number, play = true) {
  const still = useReducedMotion(), [n, setN] = useState(0);
  useEffect(() => { if (!play || n >= last) return; const x = setTimeout(() => setN(still ? last : n + 1), still ? 0 : n ? gap : first); return () => clearTimeout(x); }, [n, last, first, gap, still, play]);
  return [n, setN] as const;
}

/** The whole product in one move: scattered chat messages turn into the rows of a plan. */
export function ChatToPlan() {
  const { t } = useI18n(), box = useRef<HTMLDivElement>(null), seen = useInView(box, { once: true, amount: 0.4 }), [n, setN] = useSteps(5, 2300, 620, seen);
  const items = [
    { who: 0, say: t("Haziran olur mu? Ben 12'sinde yokum", "June? I'm away on the 12th"), at: "left-[3%] top-[5%] -rotate-3", icon: CalendarCheck, label: t("Tarih", "Dates"), value: t("16–20 Haziran", "16–20 June"), note: t("Herkes müsait", "Everyone is free") },
    { who: 1, say: t("Otel linki neredeydi ya?", "Where was that hotel link?"), at: "right-[4%] top-[25%] rotate-2", icon: Hotel, label: t("Otel", "Hotel"), value: t("Liman Otel", "Harbour Hotel"), note: t("3 oyla seçildi", "Chosen with 3 votes") },
    { who: 2, say: t("Cumartesi ne yapıyoruz?", "What are we doing on Saturday?"), at: "left-[6%] top-[47%] rotate-1", icon: MapPin, label: t("Cumartesi", "Saturday"), value: t("Koylar ve tekne", "Coves by boat"), note: t("14.00, limanda", "14:00 at the harbour") },
    { who: 3, say: t("Benzini kim ödemişti?", "Who paid for the petrol?"), at: "right-[6%] top-[69%] -rotate-2", icon: Wallet, label: t("Hesap", "Costs"), value: t("2 transferle kapanır", "Settled in 2 transfers"), note: t("Herkes aynı tabloyu görür", "Everyone sees the same table") },
  ];
  return (
    <div ref={box} className="relative">
      <LayoutGroup>
        <div aria-hidden className="relative h-[29rem] overflow-hidden rounded-photo bg-linear-to-b from-[#1d4e9e] to-[#2f7fdc] sm:h-[31rem]">
          <svg viewBox="0 0 400 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-24 w-full"><path d="M0 50q50-26 100 0t100 0 100 0 100 0V120H0Z" fill="#fff" opacity=".1" /><path d="M0 76q50-22 100 0t100 0 100 0 100 0V120H0Z" fill="#fff" opacity=".12" /></svg>
          <motion.div animate={{ opacity: n ? 1 : 0, y: n ? 0 : 40 }} initial={false} transition={{ type: "spring", stiffness: 170, damping: 24 }} className="absolute inset-x-4 top-[46%] sm:inset-x-10 sm:top-1/2">
            <div className="-translate-y-1/2 rounded-panel bg-surface p-4 shadow-2xl sm:p-5">
              <div className="flex items-center justify-between gap-3 pb-3"><div className="whitespace-nowrap"><p className="font-display text-lg font-bold leading-tight sm:text-xl">{t("Kaş'ta 5 gün", "5 days in Kaş")}</p><p className="text-sm text-muted">{t("Örnek tatil, 4 kişi", "Sample trip, 4 people")}</p></div>
                <motion.span initial={false} animate={n >= 5 ? { scale: 1, opacity: 1 } : { scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 18 }} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-good/14 px-2 py-1 text-[13px] font-semibold text-good sm:text-sm"><Check className="size-4" />{t("Plan hazır", "Plan ready")}</motion.span></div>
              <div className="grid gap-2">{items.map((m, i) => (
                <div key={i} className="h-[3.7rem] rounded-xl bg-raised/60">{n > i && (
                  <motion.div layoutId={`m${i}`} transition={{ type: "spring", stiffness: 210, damping: 26 }} style={{ borderRadius: 12 }} className="flex h-full items-center gap-3 bg-raised px-3">
                    <m.icon className="size-5 shrink-0 text-accent" /><motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.22 }} className="min-w-0 flex-1 leading-tight"><p className="truncate text-[13px] text-muted">{m.label}</p><p className="truncate font-semibold">{m.value}</p></motion.div>
                    <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="hidden text-right text-[13px] text-muted sm:block">{m.note}</motion.p>
                  </motion.div>)}</div>))}</div>
            </div>
          </motion.div>
          {items.map((m, i) => n <= i && (
            <div key={i} className={cn("absolute max-w-[82%] transition-opacity", m.at)}>
              <motion.div initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.25 + i * 0.35 }}>
                <motion.div layoutId={`m${i}`} style={{ borderRadius: 18 }} className="flex items-center gap-2.5 bg-surface py-2.5 pl-2.5 pr-4 shadow-xl"><Avatar name={CREW[m.who]} className="size-8 text-[11px]" /><span className="font-medium leading-snug">{m.say}</span></motion.div>
              </motion.div>
            </div>))}
        </div>
      </LayoutGroup>
      <Button variant="ghost" size="sm" className={cn("absolute bottom-2 right-2 text-white hover:bg-white/15", n < 5 && "invisible")} onClick={() => setN(0)}><RotateCcw />{t("Tekrar oynat", "Play again")}</Button>
    </div>
  );
}

/** Four people mark their free days; the stretch that suits everyone gets framed. */
function Dates() {
  const { t } = useI18n(), free = ["0101111110", "1110111110", "1010111111", "0011111110"];
  return (
    <Panel title={t("Haziran", "June")} note={t("4 kişi işaretledi", "4 people answered")}>
      <div className="grid grid-cols-[2rem_repeat(10,minmax(0,1fr))] items-center gap-1 sm:gap-1.5">
        {Array.from({ length: 10 }, (_, c) => <span key={c} style={{ gridColumn: c + 2, gridRow: 1 }} className="num text-center text-[13px] text-muted">{c + 12}</span>)}
        {free.map((row, r) => [<span key={r} style={{ gridColumn: 1, gridRow: r + 2 }}><Avatar name={CREW[r]} className="size-7 text-[10px]" /></span>, ...[...row].map((f, c) => (
          <span key={`${r}-${c}`} style={{ gridColumn: c + 2, gridRow: r + 2 }} className="h-10 overflow-hidden rounded-md bg-raised">{f === "1" && <motion.span initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25 + r * 0.32 + c * 0.035, type: "spring", stiffness: 380, damping: 24 }} className="block size-full rounded-md bg-primary/75" />}</span>))])}
        <motion.span initial={{ opacity: 0, scaleX: 0.5 }} animate={{ opacity: 1, scaleX: 1 }} transition={{ delay: 1.9, type: "spring", stiffness: 260, damping: 20 }} style={{ gridColumn: "6 / 11", gridRow: "1 / 6" }} className="pointer-events-none -mx-0.5 -my-1 self-stretch rounded-xl border-[3px] border-accent sm:-mx-1" />
      </div>
      <Result delay={2.15}><CalendarCheck className="size-5" />{t("16–20 Haziran, herkes müsait", "16–20 June, everyone is free")}</Result>
    </Panel>
  );
}

/** Voters move from the waiting row to the hotel they pick. */
function Vote() {
  const { t } = useI18n(), [n] = useSteps(5, 700, 520), pick = [1, 0, 1, 1];
  const hotels = [t("Koy Evi", "Cove House"), t("Liman Otel", "Harbour Hotel"), t("Taş Konak", "Stone Mansion")];
  const who = (h: number) => CREW.filter((_, i) => i < n && pick[i] === h);
  return (
    <LayoutGroup id={useId()}><Panel title={t("Hangi otel?", "Which hotel?")} note={t("4 oy", "4 votes")}>
      <div className="mb-3 flex h-9 items-center gap-1.5"><span className="mr-1 text-sm text-muted">{n < 4 ? t("Oy bekleniyor", "Waiting for votes") : t("Herkes oy verdi", "Everyone has voted")}</span>{CREW.map((c, i) => i >= n && <motion.span key={c} layoutId={c}><Avatar name={c} className="size-8 text-[11px]" /></motion.span>)}</div>
      <div className="grid gap-2.5">{hotels.map((h, i) => { const v = who(i), won = n >= 5 && i === 1; return (
        <div key={h} className={cn("relative overflow-hidden rounded-xl border-2 p-3 transition-colors duration-300", won ? "border-good" : "border-line")}>
          <motion.span initial={false} animate={{ width: `${v.length * 25}%` }} transition={{ type: "spring", stiffness: 160, damping: 22 }} className={cn("absolute inset-y-0 left-0", won ? "bg-good/15" : "bg-primary/12")} />
          <span className="relative flex h-8 items-center gap-2"><b className="flex-1 truncate font-semibold">{h}</b><span className="flex -space-x-2">{v.map((c) => <motion.span key={c} layoutId={c} transition={{ type: "spring", stiffness: 240, damping: 24 }} className="flex rounded-full bg-surface ring-2 ring-surface"><Avatar name={c} className="size-7 sm:size-8 text-[11px]" /></motion.span>)}</span><span className="num w-4 text-right font-semibold">{v.length}</span></span>
        </div>); })}</div>
      <Result delay={2.9}><Check className="size-5" />{t("Liman Otel kazandı", "Harbour Hotel wins")}</Result>
    </Panel></LayoutGroup>
  );
}

/** A route draws itself across the bay while the day fills up. */
function Day() {
  const { t } = useI18n(), stops = [["09.30", t("Limanda kahvaltı", "Breakfast by the harbour"), 62, 106], ["11.00", t("Antik tiyatro", "Ancient theatre"), 138, 48], ["14.00", t("Tekneyle koylar", "Coves by boat"), 236, 92], ["19.30", t("Gün batımı", "Sunset"), 334, 42]] as const;
  const d = "M62 106C78 70 104 52 138 48S196 92 236 92 300 58 334 42";
  return (
    <Panel title={t("19 Haziran, Cumartesi", "Saturday 19 June")} note={t("4 durak", "4 stops")}>
      <div className="overflow-hidden rounded-xl"><svg viewBox="0 0 400 150" className="block w-full bg-[#d9ead2] dark:bg-[#24453f]">
        <path d="M0 150V124c40 10 70-6 104 2s40 14 70 4 30-34 66-36 44 26 80 20 52-30 80-28v64Z" className="fill-[#8fc1ee] dark:fill-[#1d4e9e]" /><path d="M0 70C90 84 130 10 220 26s110 60 180 44" fill="none" className="stroke-white dark:stroke-white/25" strokeWidth="7" />
        <motion.path d={d} fill="none" stroke="var(--accent)" strokeWidth="4.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.5, duration: 2, ease: "easeInOut" }} />
        {stops.map(([, n, x, y], i) => <g key={n} transform={`translate(${x} ${y})`}><motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.45 + i * 0.62, type: "spring", stiffness: 420, damping: 17 }}><circle r="13" fill="var(--accent)" stroke="#fff" strokeWidth="3" /><text textAnchor="middle" y="5" fontSize="14" fontWeight="700" fill="var(--accent-fg)">{i + 1}</text></motion.g></g>)}
      </svg></div>
      <ul className="mt-3 grid gap-1.5">{stops.map(([h, n], i) => <motion.li key={n} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.55 + i * 0.62, type: "spring", stiffness: 260, damping: 24 }} className="flex items-center gap-3 rounded-lg bg-raised px-3 py-2"><span className="num w-11 text-sm text-muted">{h}</span><span className="truncate font-medium">{n}</span></motion.li>)}</ul>
    </Panel>
  );
}
function Panel({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return <div className="w-full max-w-md rounded-panel bg-surface p-4 shadow-2xl sm:p-5"><div className="mb-4 flex items-baseline justify-between gap-3"><p className="font-display text-base font-bold sm:text-lg">{title}</p><p className="shrink-0 text-sm text-muted">{note}</p></div>{children}</div>;
}
function Result({ delay, children }: { delay: number; children: React.ReactNode }) {
  const still = useReducedMotion();
  return <motion.p initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, type: "spring", stiffness: 300, damping: 22 }} className="mt-4 flex items-center gap-2 font-semibold text-good">{children}</motion.p>;
}
export const SCENES = [Dates, Vote, Day];
export const STAGE = "flex items-center justify-center rounded-photo p-4 transition-colors duration-700 sm:p-8";
export const TONES = ["bg-[#1d4e9e]", "bg-[#8b3a78]", "bg-[#1f6f78]"];

/** Phone layout: the scene under its own text, started when it comes into view. */
export function InlineScene({ i }: { i: number }) {
  const ref = useRef<HTMLDivElement>(null), on = useInView(ref, { once: true, amount: 0.45 }), S = SCENES[i];
  return <div ref={ref} aria-hidden className={cn(STAGE, TONES[i], "mt-6 min-h-[27rem] lg:hidden")}>{on && <S />}</div>;
}

const SPOT = [[44, 40], [276, 40], [276, 160], [44, 160]];
/** The transfers as arrows between people; redrawn whenever the sums change. */
export function TransferMap({ moves, format }: { moves: { from: string; to: string; amount: number }[]; format: (n: number) => string }) {
  const id = useId().replace(/\W/g, "");
  return (
    <svg viewBox="0 0 320 200" aria-hidden className="mx-auto block w-full max-w-md">
      <defs><marker id={id} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 10 5 0 10Z" fill="var(--accent)" /></marker></defs>
      {moves.map((m, i) => {
        const [ax, ay] = SPOT[CREW.indexOf(m.from)], [bx, by] = SPOT[CREW.indexOf(m.to)], len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, s = format(m.amount), w = s.length * 7.4 + 14, at = ax !== bx && ay !== by ? 0.36 : 0.5;
        return <g key={`${m.from}${m.to}${m.amount}`}>
          <motion.path d={`M${ax + ux * 27} ${ay + uy * 27}L${bx - ux * 32} ${by - uy * 32}`} stroke="var(--accent)" strokeWidth="3" markerEnd={`url(#${id})`} initial={{ pathLength: 0, opacity: 0 }} whileInView={{ pathLength: 1, opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: i * 0.15 }} />
          <g transform={`translate(${ax + (bx - ax) * at} ${ay + (by - ay) * at})`}><rect x={-w / 2} y="-12" width={w} height="24" rx="12" fill="var(--raised)" stroke="var(--surface)" strokeWidth="2" /><text textAnchor="middle" y="4.5" fontSize="13" fontWeight="650" fill="var(--ink)">{s}</text></g>
        </g>; })}
      {CREW.map((c, i) => <g key={c} transform={`translate(${SPOT[i][0]} ${SPOT[i][1]})`}><circle r="22" fill="var(--primary)" /><text textAnchor="middle" y="5" fontSize="13" fontWeight="650" fill="var(--primary-fg)">{c}</text></g>)}
    </svg>
  );
}
