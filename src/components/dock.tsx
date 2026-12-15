"use client";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, useVelocity } from "framer-motion";
import { Plus, X } from "lucide-react";
import Link from "next/link";
import { Dialog as D } from "radix-ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Icon = React.ComponentType<{ className?: string }>;
export interface DockItem { to: string; label: string; icon: Icon; on: boolean }
export type DockLink = React.ComponentType<{ to: string; className?: string; children?: React.ReactNode; "aria-current"?: "page" }>;
const H = 66, PAD = 16, REACH = 40, DEPTH = 34, BUBBLE = 44, TOP = 6;
const AppLink: DockLink = ({ to, ...p }) => <Link href={to} prefetch {...p} />;

/** The bar outline, with a dip of `depth` centred on `x`. Corners give way when the dip reaches them. */
export function dockPath(w: number, x: number, depth: number, reach: number) {
  const l = Math.max(x - reach, 7), r = Math.min(x + reach, w - 7), cl = depth > 1 ? Math.min(26, l) : 26, cr = depth > 1 ? Math.min(26, w - r) : 26, d = Math.max(depth, 0);
  return `M0 26Q0 0 ${cl} 0H${Math.max(l, cl)}C${x - (x - l) * 0.6} 0 ${x - (x - l) * 0.62} ${d} ${x} ${d}S${x + (r - x) * 0.6} 0 ${Math.min(r, w - cr)} 0H${w - cr}Q${w} 0 ${w} 26V${H - 26}Q${w} ${H} ${w - 26} ${H}H26Q0 ${H} 0 ${H - 26}Z`;
}

/** Floating phone navigation: the bar's surface dips under the open section and the dip flows to the next one. */
export function Dock({ label, items, link: L = AppLink, hub, className }: { label: string; items: DockItem[]; link?: DockLink; hub: React.ReactNode; className?: string }) {
  const bar = useRef<HTMLDivElement>(null), [w, setW] = useState(0), still = useReducedMotion(), at = items.findIndex((i) => i.on), shown = at >= 0;
  const target = useMotionValue(0), spring = useSpring(target, { stiffness: 420, damping: 30, mass: 0.9 }), x = still ? target : spring, speed = useVelocity(spring), open = useMotionValue(shown ? 1 : 0), placed = useRef(false);
  const pace = useTransform(speed, (v) => (still ? 0 : Math.min(Math.abs(v) / 2400, 1)));
  const path = useTransform(() => dockPath(w, x.get(), DEPTH * open.get() * (1 - pace.get() * 0.3), REACH + pace.get() * 9));
  const left = useTransform(x, (v) => v - BUBBLE / 2), sx = useTransform(() => open.get() * (1 + pace.get() * 0.22)), sy = useTransform(() => open.get() * (1 - pace.get() * 0.16));
  useLayoutEffect(() => { const el = bar.current!, o = new ResizeObserver(() => { placed.current = false; setW(el.clientWidth); }); o.observe(el); return () => o.disconnect(); }, []);
  useLayoutEffect(() => {
    if (!w || at < 0) return;
    const to = PAD + ((w - PAD * 2) / items.length) * (at + 0.5);
    if (placed.current && open.get() > 0.1) target.set(to); else { target.jump(to); spring.jump(to); placed.current = true; }
  }, [w, at, items.length, target, spring, open]);
  useEffect(() => { const a = animate(open, shown ? 1 : 0, still ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 26 }); return () => a.stop(); }, [shown, still, open]);
  return (
    <div className={cn("no-print pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-linear-to-t from-bg from-35% to-transparent px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-10", className)}>
      <div className="pointer-events-auto mx-auto flex max-w-md items-center gap-2">
        <nav aria-label={label} className="relative min-w-0 flex-1 [--dock-on:#ffffff] [--dock:#12213a] dark:[--dock-on:#04242b] dark:[--dock:#17344b]">
          <div ref={bar} className="relative h-[66px]">
            {w > 0 ? <svg aria-hidden width={w} height={H} className="absolute inset-0 overflow-visible drop-shadow-[0_8px_16px_rgb(10_22_41/0.32)]"><motion.path d={path} fill="var(--dock)" /></svg> : <div className="absolute inset-0 rounded-[26px] bg-[#12213a] dark:bg-[#17344b]" />}
            <motion.i aria-hidden style={{ x: left, scaleX: sx, scaleY: sy, top: TOP - BUBBLE / 2, width: BUBBLE, height: BUBBLE }} className="absolute left-0 rounded-full bg-[#2f6bd0] bg-linear-to-br from-[#3a78e0] to-[#0e8f9a] shadow-[0_1px_0_rgb(255_255_255/.35)_inset,0_8px_18px_rgb(14_143_154/0.45)] dark:from-primary dark:to-[#8fe3d6]" />
            <ul className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, paddingInline: PAD }}>{items.map((i) => (
              <li key={i.to}><L to={i.to} aria-current={i.on ? "page" : undefined} className={cn("relative flex h-full flex-col items-center justify-end rounded-2xl pb-2 text-[11.5px] font-medium text-[#c3d0e6] outline-offset-0 focus-visible:outline-white", i.on && "font-semibold text-white")}>
                <motion.span aria-hidden initial={false} animate={{ y: i.on ? TOP - 24 : 0, color: i.on ? "var(--dock-on)" : "#c3d0e6" }} transition={{ type: "spring", stiffness: 420, damping: i.on ? 22 : 32 }} className="absolute top-[13px]"><i.icon className="size-[22px]" /></motion.span>
                <span className="whitespace-nowrap">{i.label}</span></L></li>))}</ul>
          </div>
        </nav>
        {hub}
      </div>
    </div>
  );
}
/** The round button beside the bar. */
export const hubClass = "grid size-[62px] shrink-0 place-items-center content-center rounded-full shadow-[0_8px_18px_rgb(10_22_41/0.32)] transition-transform active:scale-90";

/** One third of a parasol seen from above: two gores with a scalloped edge, the second one in shade. */
const at = (deg: number, r: number) => `${(32 + Math.sin((deg * Math.PI) / 180) * r).toFixed(2)} ${(33 - Math.cos((deg * Math.PI) / 180) * r).toFixed(2)}`;
const PANEL = `M32 33L${at(-60, 31)}Q${at(-30, 25.5)} ${at(0, 31)}Q${at(30, 25.5)} ${at(60, 31)}Z`, SHADE = `M32 33L${at(0, 31)}Q${at(30, 25.5)} ${at(60, 31)}Z`, TINT = ["#b81d65", "#1d4e9e", "#8b3a78"];
export interface BloomAction { href: string; label: string; icon: Icon }
/** The plus button. It opens the logo's parasol, seen from above: three panels, three things to add. */
export function BloomMenu({ actions }: { actions: [BloomAction, BloomAction, BloomAction] }) {
  const { t } = useI18n(), [open, setOpen] = useState(false);
  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger aria-label={t("Yeni ekle", "Add new")} className={cn(hubClass, "bg-accent bg-linear-to-br from-accent to-[#e8573f] text-accent-fg shadow-[0_1px_0_rgb(255_255_255/.3)_inset,0_10px_24px_-6px_var(--accent)]")}><motion.span initial={false} animate={{ rotate: open ? 135 : 0 }} transition={{ type: "spring", stiffness: 300, damping: 18 }}><Plus className="size-7" /></motion.span></D.Trigger>
      <AnimatePresence>{open && (
        <D.Portal forceMount>
          <D.Overlay asChild forceMount><motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} className="fixed inset-0 z-40 bg-[#0b1629]/75 backdrop-blur-md" /></D.Overlay>
          <D.Content forceMount aria-describedby={undefined} onClick={(e) => e.target === e.currentTarget && setOpen(false)} className="fixed inset-0 z-50 flex flex-col items-center justify-end pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none">
            <D.Title asChild><motion.h2 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ duration: 0.2 }} className="pointer-events-none mb-3 font-display text-2xl font-bold text-white">{t("Ne eklemek istersin?", "What would you like to add?")}</motion.h2></D.Title>
            <div className="pointer-events-none relative aspect-square w-[min(23rem,100vw,58dvh)]">
              {actions.map((a, i) => { const turn = i * 120, rad = (turn * Math.PI) / 180; return (
                <motion.div key={a.href} initial={{ scale: 0, rotate: -70 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, rotate: 50, transition: { duration: 0.18 } }} transition={{ type: "spring", stiffness: 260, damping: 19, delay: i * 0.055 }} style={{ originX: 0.5, originY: 33 / 64 }} className="absolute inset-0">
                  <svg viewBox="0 0 64 64" aria-hidden className="absolute inset-0 size-full overflow-visible"><g transform={`rotate(${turn} 32 33) translate(0 -0.7)`}><path d={PANEL} fill={TINT[i]} /><path d={SHADE} fill="#0b1629" opacity=".13" /></g></svg>
                  <Link href={a.href} onClick={() => setOpen(false)} style={{ left: `${50 + Math.sin(rad) * 27}%`, top: `${51.6 - Math.cos(rad) * 27}%` }} className="pointer-events-auto absolute grid size-[34%] -translate-x-1/2 -translate-y-1/2 place-items-center content-center gap-1.5 rounded-full text-center text-[15px] font-semibold leading-tight text-white focus-visible:outline-white active:bg-white/15"><a.icon className="size-7" />{a.label}</Link>
                </motion.div>); })}
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 320, damping: 18, delay: 0.12 }} className="absolute left-1/2 top-[51.6%] -ml-7 -mt-7"><D.Close aria-label={t("Kapat", "Close")} className="pointer-events-auto grid size-14 place-items-center rounded-full bg-[#f0b429] text-[#12213a] ring-4 ring-[#0b1629] focus-visible:outline-white"><X className="size-6" /></D.Close></motion.div>
            </div>
          </D.Content>
        </D.Portal>)}</AnimatePresence>
    </D.Root>
  );
}
