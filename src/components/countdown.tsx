"use client";
import { msUntil } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useTick } from "@/lib/tick";
import { cn } from "@/lib/utils";

/** Live countdown to a wall-clock moment at the destination. */
export function Countdown({ day, time = "00:00", zone, className }: { day: string; time?: string; zone: string; className?: string }) {
  const { t } = useI18n(), now = useTick(1000);
  const s = now ? Math.max(0, Math.floor(msUntil(day, time, zone, new Date(now)) / 1000)) : 0;
  const parts = [[Math.floor(s / 86400), t("gün", "days")], [Math.floor(s / 3600) % 24, t("saat", "hours")], [Math.floor(s / 60) % 60, t("dakika", "min")], [s % 60, t("saniye", "sec")]] as const;
  return (
    <div role="timer" aria-label={t(`${parts[0][0]} gün ${parts[1][0]} saat kaldı`, `${parts[0][0]} days ${parts[1][0]} hours to go`)} className={cn("flex items-baseline gap-3 sm:gap-6", !now && "invisible", className)}>
      {parts.map(([n, l], i) => <span key={l} aria-hidden className="num"><span className={cn("font-display font-bold leading-none", i === 0 ? "text-5xl sm:text-8xl" : "text-xl sm:text-4xl")}>{i ? String(n).padStart(2, "0") : n}</span><span className="ml-0.5 text-[13px] font-medium sm:ml-1 sm:text-sm">{l}</span></span>)}
    </div>
  );
}
