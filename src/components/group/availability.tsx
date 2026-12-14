"use client";
import { addMonths, endOfMonth, getDay, startOfMonth } from "date-fns";
import { CalendarCheck, Check, ChevronLeft, ChevronRight, HelpCircle, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, Panel, Segmented } from "@/components/ui/misc";
import { act, useTable } from "@/lib/data";
import { days, fmt, fmtRange, iso, suggestDates, type Avail } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useMe, type GroupInfo } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import type { Availability } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AvailabilityCalendar({ g }: { g: GroupInfo }) {
  const { t, l } = useI18n(), { uid } = useMe(), gid = g.group!.id, today = iso(new Date());
  const [month, setMonth] = useState(() => startOfMonth(new Date())), [brush, setBrush] = useState<Avail | "clear">("yes"), [anchor, setAnchor] = useState<string | null>(null), [len, setLen] = useState("7"), [horizon, setHorizon] = useState("6"), [busy, setBusy] = useState(false);
  const { rows } = useTable<Availability>("availability", { group_id: gid });
  const members = g.members.map((m) => m.user_id);
  const byDay = useMemo(() => { const m = new Map<string, Availability[]>(); rows.forEach((r) => m.set(r.day, [...(m.get(r.day) ?? []), r])); return m; }, [rows]);
  const answered = new Set(rows.filter((r) => r.day >= today).map((r) => r.user_id));
  const memberKey = members.join();
  const best = useMemo(() => suggestDates(members, rows, today, iso(endOfMonth(addMonths(new Date(), Number(horizon)))), Math.min(60, Math.max(1, Number(len) || 1))), [rows, len, horizon, memberKey]); // eslint-disable-line react-hooks/exhaustive-deps
  async function paint(d: string) {
    if (d < today || busy) return;
    if (!anchor) { setAnchor(d); return; }
    const range = days(anchor < d ? anchor : d, anchor < d ? d : anchor);
    setAnchor(null); setBusy(true);
    const q = sb().from("availability");
    await act(brush === "clear" ? q.delete().eq("group_id", gid).eq("user_id", uid).in("day", range) : q.upsert(range.map((day) => ({ group_id: gid, user_id: uid, day, status: brush }))), ["availability"]);
    setBusy(false);
  }
  const cells = days(iso(month), iso(endOfMonth(month))), offset = (getDay(month) + 6) % 7;
  const names = (ids: string[]) => ids.map((i) => g.userName(i).split(" ")[0]).join(", ");
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
      <Panel>
        <div className="flex items-center justify-between"><h2 className="capitalize">{fmt(month, "LLLL yyyy", l)}</h2><div className="flex"><Button variant="ghost" size="icon" aria-label={t("Önceki ay", "Previous month")} disabled={iso(month) <= today.slice(0, 8) + "01"} onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></Button><Button variant="ghost" size="icon" aria-label={t("Sonraki ay", "Next month")} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></Button></div></div>
        <Segmented label={t("İşaretleme türü", "Mark as")} className="my-3" value={brush} onChange={setBrush} items={[{ value: "yes", label: <><Check />{t("Müsaitim", "Free")}</> }, { value: "maybe", label: <><HelpCircle />{t("Belki", "Maybe")}</> }, { value: "no", label: <><X />{t("Gelemem", "Busy")}</> }, { value: "clear", label: t("Temizle", "Clear") }]} />
        <p aria-live="polite" className="mb-3 text-sm text-muted">{anchor ? t(`${fmt(anchor, "d MMMM", l)} seçildi. Aralığın son gününe dokun, tek gün için aynı güne tekrar dokun.`, `${fmt(anchor, "d MMMM", l)} selected. Tap the last day, or the same day again for a single day.`) : t("Önce ilk güne, sonra son güne dokun. Hücrenin altındaki çubuk grubun durumunu gösterir.", "Tap the first day, then the last day. The bar in each cell shows the whole group.")}</p>
        <div className="grid grid-cols-7 gap-1 text-center">
          {cells.slice(0, 7).map((_, i) => <span key={i} className="pb-1 text-[13px] text-muted">{fmt(`2024-01-0${i + 1}`, "EEEEEE", l)}</span>)}
          {cells.map((d, i) => {
            const list = byDay.get(d) ?? [], mine = list.find((r) => r.user_id === uid)?.status, n = (s: Avail) => list.filter((r) => r.status === s).length;
            return (
              <button key={d} disabled={d < today} style={i === 0 ? { gridColumnStart: offset + 1 } : undefined} onClick={() => void paint(d)} aria-label={`${fmt(d, "d MMMM EEEE", l)}. ${t("Sen", "You")}: ${mine ? { yes: t("müsait", "free"), maybe: t("belki", "maybe"), no: t("gelemem", "busy") }[mine] : t("işaretlenmedi", "not set")}. ${t(`${n("yes")} müsait, ${n("no")} gelemiyor`, `${n("yes")} free, ${n("no")} busy`)}`}
                className={cn("relative flex aspect-square flex-col items-center justify-center rounded-xl border text-sm font-medium disabled:opacity-35", mine === "yes" && "border-good bg-good/15", mine === "maybe" && "border-sun bg-sun/20", mine === "no" && "border-bad bg-bad/12", anchor === d && "ring-3 ring-ring")}>
                <span className="num">{Number(d.slice(8))}</span>{mine && <span aria-hidden className="h-3.5">{mine === "yes" ? <Check className="size-3.5 text-good" /> : mine === "no" ? <X className="size-3.5 text-bad" /> : <HelpCircle className="size-3.5 text-warn" />}</span>}
                {list.length > 0 && <span aria-hidden className="absolute inset-x-1.5 bottom-1 flex h-1 overflow-hidden rounded-full bg-raised">{(["yes", "maybe", "no"] as const).map((s) => <i key={s} className={{ yes: "bg-good", maybe: "bg-sun", no: "bg-bad" }[s]} style={{ width: `${(n(s) / members.length) * 100}%` }} />)}</span>}
              </button>
            );
          })}
        </div>
      </Panel>
      <div>
        <h2>{t("En uygun tarihler", "Best dates")}</h2>
        <div className="my-3 grid grid-cols-2 gap-3"><label className="text-sm font-medium">{t("Kaç gün?", "How many days?")}<Input type="number" min={1} max={60} value={len} onChange={(e) => setLen(e.target.value)} className="mt-1" /></label><label className="text-sm font-medium">{t("Kaç ay ileriye?", "Months ahead")}<Input type="number" min={1} max={18} value={horizon} onChange={(e) => setHorizon(String(Math.min(18, Math.max(1, Number(e.target.value) || 1))))} className="mt-1" /></label></div>
        {!best.length ? <p className="text-muted">{t("Üyeler müsait günlerini işaretledikçe öneriler burada çıkar.", "Suggestions appear once members mark their free days.")}</p> : (
          <ol className="grid gap-2.5">{best.map((o, i) => <li key={o.start} className={cn("rounded-panel border bg-surface p-4", i === 0 && "border-primary")}>
            <div className="flex items-start justify-between gap-2"><p className="font-display text-lg font-semibold">{fmtRange(o.start, o.end, l)}</p>{o.blocked.length === 0 && o.unknown.length === 0 && o.maybe.length === 0 ? <Badge tone="good"><CalendarCheck />{t("Herkes uygun", "Everyone is free")}</Badge> : <Badge>{t(`${o.free} / ${members.length} uygun`, `${o.free} of ${members.length} free`)}</Badge>}</div>
            <div className="mt-1 text-sm text-muted">{o.blocked.length > 0 && <p>{t("Gelemeyen", "Busy")}: {names(o.blocked)}</p>}{o.maybe.length > 0 && <p>{t("Belki", "Maybe")}: {names(o.maybe)}</p>}{o.unknown.length > 0 && <p>{t("İşaretlemeyen", "No answer")}: {names(o.unknown)}</p>}</div>
            <Button asChild size="sm" variant={i === 0 ? "primary" : "outline"} className="mt-3"><Link href={`/app/trips/new?group=${gid}&start=${o.start}&end=${o.end}`}>{t("Bu tarihlerle tatil oluştur", "Create a trip with these dates")}</Link></Button></li>)}</ol>
        )}
        {members.length > answered.size && <p className="mt-4 text-sm text-muted">{t("Henüz işaretlemeyenler", "Still to answer")}: {names(members.filter((m) => !answered.has(m)))}</p>}
      </div>
    </div>
  );
}
