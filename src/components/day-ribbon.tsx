"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { days, fmt, zonedNow } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface RibbonInfo { activities?: number; weather?: React.ReactNode }
/**
 * The trip as a strip of days: TATİLPLANLA's signature element. One cell per day, dots for planned activities,
 * a bar where a hotel night is covered, today raised.
 */
export function DayRibbon({ start, end, zone, info, value, onSelect, href, covered, light }: { start: string; end: string; zone: string; info?: Record<string, RibbonInfo>; value?: string; onSelect?: (d: string) => void; href?: (d: string) => string; covered?: (d: string) => boolean; light?: boolean }) {
  const { l, t } = useI18n(), list = days(start, end), today = zonedNow(zone).day, box = useRef<HTMLDivElement>(null), focus = value ?? today;
  useEffect(() => { const b = box.current, c = b?.querySelector<HTMLElement>(`[data-day="${focus}"]`); if (b && c) b.scrollLeft = c.offsetLeft - b.clientWidth / 2 + c.clientWidth / 2; }, [focus]);
  return (
    <div ref={box} className="scroll-x relative -mx-1 flex gap-1.5 px-1 py-1.5">
      {list.map((d, i) => {
        const n = info?.[d]?.activities ?? 0, on = value === d, past = d < today;
        const C = onSelect ? "button" : href ? Link : "div";
        return (
          <C key={d} data-day={d} href={href?.(d) as string} {...(onSelect ? { type: "button" as const, onClick: () => onSelect(d), "aria-pressed": on } : href ? { "aria-label": t(`${fmt(d, "d MMMM EEEE", l)}, ${n} plan. Programda aç`, `${fmt(d, "EEEE d MMMM", l)}, ${n} plans. Open in programme`) } : {})}
            className={cn((onSelect || href) && "cursor-pointer active:scale-95", href && (light ? "hover:bg-white/30" : "hover:bg-raised"), "relative flex min-w-14 flex-1 flex-col items-center rounded-2xl px-2 pb-3 pt-2 transition-[background-color,transform,box-shadow]", light ? "bg-white/15 text-white backdrop-blur-md" : "border bg-surface", past && !light && "bg-raised", d === today && (light ? "bg-white text-[#12213a]" : "border-accent"), on && "-translate-y-0.5 border-transparent bg-primary bg-linear-to-b from-primary to-[#0b6b86] text-primary-fg opacity-100 shadow-[0_10px_22px_-10px_var(--primary)] dark:to-[#8fe3d6]")}>
            <span className="text-[12px] opacity-90">{fmt(d, "EEE", l)}</span>
            <span className="num font-display text-xl font-bold leading-tight">{fmt(d, "d", l)}</span>
            {(i === 0 || d.endsWith("-01")) && <span className="text-[11px] opacity-85">{fmt(d, "MMM", l)}</span>}
            {info?.[d]?.weather && <span className="mt-0.5 text-[12px]">{info[d].weather}</span>}
            <span className="sr-only">{t(`${n} aktivite`, `${n} activities`)}</span><span aria-hidden className="mt-auto flex h-2.5 items-end gap-0.5">{Array.from({ length: Math.min(n, 4) }, (_, k) => <i key={k} className={cn("size-1.5 rounded-full", on ? "bg-primary-fg" : "bg-sun")} />)}</span>
            {covered?.(d) && <span aria-hidden className={cn("absolute inset-x-2 bottom-1 h-0.5 rounded-full", on ? "bg-primary-fg" : "bg-good")} />}
          </C>
        );
      })}
    </div>
  );
}
