"use client";
import Link from "next/link";
import { fmtRange, msUntil, nights, phase } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import type { Trip } from "@/lib/types";
import { Cover } from "../cover";
import { Badge } from "../ui/misc";

export function TripCard({ x, group, cities, big, compact }: { x: Trip; group?: string; cities: string[]; big?: boolean; compact?: boolean }) {
  const { t, l } = useI18n(), ph = phase(x), left = Math.ceil(msUntil(x.start_date, "00:00", x.timezone) / 86400_000);
  return (
    <Link href={`/app/trips/${x.id}`} className="group block overflow-hidden rounded-photo">
      <Cover src={x.cover_url} className={`flex items-end text-white ${big ? "h-72 sm:h-96" : compact ? "h-48" : "h-60"}`}><div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#0b1629]/85 via-[#0b1629]/15 to-transparent" />
        <div className="w-full p-5 sm:p-6"><div className="mb-2 flex flex-wrap gap-1.5">{ph === "active" && <Badge className="bg-accent text-accent-fg">{t("Şu anda tatildesiniz", "Happening now")}</Badge>}{ph === "upcoming" && <Badge className="bg-white text-[#12213a]">{left <= 0 ? t("Bugün", "Today") : t(`${left} gün kaldı`, `${left} days to go`)}</Badge>}{x.status === "planning" && ph === "upcoming" && <Badge className="bg-white/20 text-white">{t("Planlanıyor", "Planning")}</Badge>}</div>
          <h2 className={big ? "text-3xl sm:text-4xl" : compact ? "text-xl" : "text-2xl"}>{x.name}</h2><p className="mt-1 opacity-90">{cities.join(", ")}{cities.length > 0 && <br />}{fmtRange(x.start_date, x.end_date, l)}, {t(`${nights(x.start_date, x.end_date)} gece`, `${nights(x.start_date, x.end_date)} nights`)}{group && `, ${group}`}</p></div></Cover>
    </Link>
  );
}
