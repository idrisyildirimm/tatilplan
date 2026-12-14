"use client";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

export type TicketState = "idle" | "busy" | "error" | "done";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Lets the plane land and the stub tear before leaving the page. */
export const boarding = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? Promise.resolve() : wait(850));

const A = { x: 58, y: 106 }, B = { x: 208, y: -34 }, C = { x: 358, y: 106 };
/** Point and heading on the flight arc, 0: home, 1: holiday. */
export function flight(p: number) {
  const q = 1 - p, dx = 2 * q * (B.x - A.x) + 2 * p * (C.x - B.x), dy = 2 * q * (B.y - A.y) + 2 * p * (C.y - B.y);
  return { x: q * q * A.x + 2 * q * p * B.x + p * p * C.x, y: q * q * A.y + 2 * q * p * B.y + p * p * C.y, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** A boarding pass from home to holiday. Filling in the form flies the plane and brings up the morning. */
export function Ticket({ progress, state = "idle", children, stub }: { progress: number; state?: TicketState; children: React.ReactNode; stub: React.ReactNode }) {
  const shake = useAnimationControls(), still = useReducedMotion();
  useEffect(() => { if (state === "error" && !still) void shake.start({ x: [0, -9, 8, -5, 3, 0], transition: { duration: 0.42 } }); }, [state, still, shake]);
  return (
    <motion.div initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 170, damping: 22 }}>
      <motion.div animate={shake} className="drop-shadow-[0_14px_28px_rgb(16_40_84/0.16)] dark:drop-shadow-[0_14px_28px_rgb(0_0_0/0.45)]">
        <div className="ticket-body overflow-hidden rounded-t-photo bg-surface"><Sky progress={state === "done" ? 1 : state === "busy" ? 0.9 : 0.03 + Math.min(progress, 1) * 0.77} /><div className="px-6 pb-6 pt-6 sm:px-9">{children}</div></div>
        <motion.div inert={state === "done"} animate={state === "done" ? { y: 46, rotate: 5, opacity: 0 } : { y: 0, rotate: 0, opacity: 1 }} transition={{ duration: 0.4, delay: state === "done" ? 0.4 : 0, ease: "easeIn" }} style={{ originX: 0, originY: 0 }} className="ticket-stub rounded-b-photo bg-surface px-6 pb-6 pt-6 sm:px-9">{stub}</motion.div>
      </motion.div>
    </motion.div>
  );
}

/** Night to morning over the sea, with the plane at `progress` (0 to 1) of its arc. */
export function Sky({ progress }: { progress: number }) {
  const { t } = useI18n(), still = useReducedMotion(), p = useSpring(progress, { stiffness: 60, damping: 17 }), plane = useRef<SVGGElement>(null);
  const day = useTransform(p, [0.1, 0.8], [0, 1]), stars = useTransform(p, [0.05, 0.45], [0.9, 0]), sun = useTransform(p, [0, 1], [150, 46]);
  useEffect(() => { if (still) p.jump(progress); else p.set(progress); }, [progress, still, p]);
  useEffect(() => { const put = (v: number) => { const f = flight(Math.max(0, Math.min(1, v))); plane.current?.setAttribute("transform", `translate(${f.x} ${f.y}) rotate(${f.angle})`); }; put(p.get()); return p.on("change", put); }, [p]);
  const arc = `M${A.x} ${A.y}Q${B.x} ${B.y} ${C.x} ${C.y}`;
  return (
    <div aria-hidden className="relative aspect-[416/160] overflow-hidden bg-linear-to-b from-[#16264f] via-[#8b3a78] to-[#f2a65a] text-white">
      <motion.div style={{ opacity: day }} className="absolute inset-0 bg-linear-to-b from-[#2f7fdc] to-[#cfe8fb]" />
      <svg viewBox="0 0 416 160" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <motion.g style={{ opacity: stars }} fill="#fff">{[[34, 22, 1.1], [92, 40, 0.9], [131, 16, 1.3], [188, 30, 0.8], [247, 14, 1.1], [301, 34, 0.9], [352, 18, 1.3], [391, 46, 0.9]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</motion.g>
        <motion.circle cx="286" cy={sun} r="23" fill="#f7c04a" />
        <g fill="#fff" opacity=".85" className="ticket-cloud"><path d="M96 66a9 9 0 0 1 8-9 12 12 0 0 1 22-2 9 9 0 0 1 12 11Z" /><path d="M318 44a7 7 0 0 1 6-7 9 9 0 0 1 17-1 7 7 0 0 1 9 8Z" /></g>
        <path d={arc} fill="none" stroke="#fff" strokeWidth="1.8" strokeDasharray="1 7" strokeLinecap="round" /><motion.path d={arc} fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" style={{ pathLength: p }} />
        <path className="ticket-wave" d="M-64 120q16-9 32 0t32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0V170H-64Z" fill="#2f6bd0" />
        <path className="ticket-wave ticket-wave-slow" d="M-64 129q16-9 32 0t32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0V170H-64Z" fill="#1d4e9e" />
        <circle cx={A.x} cy={A.y} r="4.5" fill="#fff" /><circle cx={C.x} cy={C.y} r="4.5" fill="#f7c04a" stroke="#fff" strokeWidth="2" />
        <g ref={plane}><path d="M19 0c0-2.6-3-3.6-6-3.6H5L-4-15h-4.5l4 11.4h-8L-16-8.5h-3.4L-17 0l-2.4 8.5h3.4l3.5-4.9h8L-8.5 15H-4L5 3.6h8c3 0 6-1 6-3.6Z" fill="#fff" stroke="#16264f" strokeOpacity=".25" strokeWidth="1" /></g>
      </svg>
      <p className="absolute inset-x-6 bottom-1.5 flex items-end justify-between font-display text-[15px] sm:bottom-2.5 sm:text-lg font-bold leading-none sm:inset-x-9"><span className="h-5">{t("Ev", "Home")}</span><Flap words={["Roma", "Antalya", "Atina", t("Tatil", "Holiday")]} /></p>
    </div>
  );
}
/** Runs through a few destinations once, like an airport board, then rests on the last word. */
function Flap({ words }: { words: string[] }) {
  const still = useReducedMotion(), [i, setI] = useState(0), last = words.length - 1;
  useEffect(() => { if (i >= last) return; const x = setTimeout(() => setI(still ? last : i + 1), still ? 0 : 650); return () => clearTimeout(x); }, [i, last, still]); // the first render matches the server
  return <span className="relative inline-grid h-5 justify-items-end [perspective:200px]"><AnimatePresence initial={false}><motion.span key={i} initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ rotateX: -90, opacity: 0 }} transition={{ duration: 0.2 }} className="col-start-1 row-start-1">{words[i]}</motion.span></AnimatePresence></span>;
}
