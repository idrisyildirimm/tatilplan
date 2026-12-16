"use client";
import { Check, ChevronDown, Clock, HandCoins, UserRoundX } from "lucide-react";
import { useState } from "react";
import { buildBoard, type BoardRow, type DueLine } from "@/lib/board";
import { act } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useRates, type Finance, type PaymentState } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { cn } from "@/lib/utils";
import { Avatar, Badge, Segmented } from "../ui/misc";
import { TripLink } from "./link";

export const payTone = { paid: "good", partial: "warn", pending: "plain", overdue: "bad" } as const;
export const payLabel = (s: PaymentState["state"], t: (a: string, b: string) => string) => ({ paid: t("Ödendi", "Paid"), partial: t("Kısmen ödendi", "Partly paid"), pending: t("Bekliyor", "Pending"), overdue: t("Gecikti", "Overdue") })[s];

/** One row per person (or couple / family): what they paid, what they still pay, what they get back. Every member sees the same board. */
export function PayBoard({ f, open: allOpen, go }: { f: Finance; open?: boolean; go?: (tab: "payments" | "debts") => void }) {
  const { trip, people, travelers, parties, myTraveler, travelerAvatar, travelerName } = useTrip(), { rate } = useRates(), { t, l, money } = useI18n(), [pick, setPick] = useState<boolean | null>(null), [toggled, setToggled] = useState<string[]>([]);
  const c = trip.currency, inUse = new Set([...people.map((p) => p.id), ...f.common.flatMap((e) => (e.paid_by ? [e.paid_by] : [])), ...f.shares.map((s) => s.traveler_id), ...f.settlements.flatMap((s) => [s.from_traveler, s.to_traveler])]);
  const who = travelers.filter((x) => inUse.has(x.id)), hasUnits = parties.some((p) => who.some((x) => x.party_id === p.id)), byUnit = hasUnits && (pick ?? true);
  const units = byUnit ? [...new Set(who.map((x) => x.party_id ?? x.id))].map((id) => ({ id, members: who.filter((x) => (x.party_id ?? x.id) === id).map((x) => x.id) })) : who.map((x) => ({ id: x.id, members: [x.id] }));
  const { rows, unassigned } = buildBoard({ units, bills: f.payments, transfers: byUnit ? f.unitTransfers : f.transfers, expenses: f.common, settlements: f.settlements, toTrip: (a, cur) => { const r = rate(cur, c); return r === undefined ? undefined : a * r; } });
  const mine = (r: BoardRow) => !!myTraveler && r.members.includes(myTraveler.id), list = [...rows].sort((a, b) => Number(mine(b)) - Number(mine(a)) || (b.dueCents ?? Infinity) - (a.dueCents ?? Infinity) || b.paidCents - a.paidCents), name = (id: string) => (byUnit ? f.unitName(id) : travelerName(id)), cash = (n: number) => money(n / 100, c);
  const dueText = (d: DueLine) => (d.date ? t(`Son gün ${fmt(d.date, "d MMMM", l)}`, `Due ${fmt(d.date, "d MMMM", l)}`) : t("Tarih yok", "No date"));
  const billAmount = (d: DueLine) => (d.kind === "bill" ? money(d.left!, d.currency!) : cash(d.cents!));
  const head = "mb-1.5 text-sm font-semibold";
  return (
    <section aria-labelledby="pay-board" className="rounded-panel border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-4 sm:px-6"><div><h2 id="pay-board" className="text-xl">{t("Kim ne ödedi, kim ne ödeyecek?", "Who paid, who still pays?")}</h2><p className="text-sm text-muted">{t("Grubun her üyesi bu tabloyu aynı şekilde görür.", "Every member of the group sees this same table.")}</p></div>
        {hasUnits && <Segmented label={t("Gruplama", "Group by")} value={byUnit ? "unit" : "person"} onChange={(v) => setPick(v === "unit")} items={[{ value: "person", label: t("Kişi", "Person") }, { value: "unit", label: t("Çift / aile", "Couple / family") }]} />}</div>
      <ul className="divide-y border-t">{list.map((r) => {
        const me = mine(r), isOpen = !!allOpen !== toggled.includes(r.id), next = r.due[0];
        return (
          <li key={r.id} className={cn(me && "bg-primary/6")}>
            <button type="button" aria-expanded={isOpen} aria-controls={`pb-${r.id}`} onClick={() => setToggled((o) => (o.includes(r.id) ? o.filter((x) => x !== r.id) : [...o, r.id]))} className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-3 px-5 py-3.5 text-left transition-colors hover:bg-raised/60 sm:grid-cols-[auto_1fr_8.5rem_8.5rem_auto] sm:px-6">
              <Avatar name={name(r.id)} src={byUnit ? null : travelerAvatar(r.id)} />
              <span className="min-w-0"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="font-semibold">{name(r.id)}</b>{me && <Badge tone="primary">{r.members.length > 1 ? t("Sizin", "Yours") : t("Sen", "You")}</Badge>}{r.overdue && <Badge tone="bad">{t("Gecikti", "Overdue")}</Badge>}</span>
                <span className="block text-[13px] text-muted">{next ? (next.kind === "bill" ? `${next.title}, ${dueText(next).replace(/^./, (x) => x.toLocaleLowerCase(l))}` : t(`Borç: ${name(next.to!)}`, `Debt to ${name(next.to!)}`)) : r.owedCents > 0 ? t(`${cash(r.owedCents)} alacağı var`, `Gets back ${cash(r.owedCents)}`) : t("Ödeyeceği bir şey yok", "Nothing left to pay")}{r.due.length > 1 && t(` ve ${r.due.length - 1} ödeme daha`, ` and ${r.due.length - 1} more`)}</span></span>
              <span className="flex items-center gap-2 sm:order-last">{!isOpen && <b className={cn("num sm:hidden", r.overdue ? "text-bad" : r.dueCents ? "text-warn" : "text-muted")}>{r.dueCents === null ? "–" : cash(r.dueCents)}</b>}<ChevronDown aria-hidden className={cn("size-5 text-muted transition-transform", isOpen && "rotate-180")} /></span>
              <span className={cn("col-span-3 grid grid-cols-2 gap-3 sm:contents", !isOpen && "max-sm:hidden")}>
                <span className="sm:text-right"><span className="block text-[13px] text-muted">{t("Ödedi", "Paid")}</span><b className={cn("num text-lg", r.paidCents > 0 && "text-good")}>{cash(r.paidCents)}</b></span>
                <span className="sm:text-right"><span className="block text-[13px] text-muted">{t("Ödeyecek", "Still pays")}</span><b className={cn("num text-lg", r.overdue ? "text-bad" : r.dueCents !== 0 && "text-warn")}>{r.dueCents === null ? t("Kur alınamadı", "No rate") : cash(r.dueCents)}</b></span></span>
            </button>
            {isOpen && <div id={`pb-${r.id}`} className="grid gap-x-10 gap-y-5 px-5 pb-5 sm:px-6 md:grid-cols-2">
              <div><h3 className={head}>{t("Ödedikleri", "Paid so far")}</h3>{!r.paid.length ? <p className="text-sm text-muted">{t("Henüz bir ödeme yapmadı.", "No payments yet.")}</p> : <ul className="divide-y text-sm">{r.paid.map((p) => <li key={p.id} className="flex items-start gap-2.5 py-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-good" /><span className="min-w-0 flex-1">{p.kind === "expense" ? p.title : t(`Borç ödemesi: ${travelerName(p.to)}`, `Debt paid to ${travelerName(p.to)}`)}<span className="block text-[13px] text-muted">{fmt(p.date, "d MMMM", l)}{r.members.length > 1 && `, ${travelerName(p.by)}`}</span></span><b className="num">{cash(p.cents)}</b></li>)}</ul>}</div>
              <div><h3 className={head}>{t("Ödeyecekleri", "Still to pay")}</h3>{!r.due.length ? <p className="text-sm text-muted">{t("Ödeyeceği bir şey kalmadı.", "Nothing left to pay.")}</p> : <ul className="divide-y text-sm">{r.due.map((d) => <li key={d.id}><TripLink to={d.kind === "bill" ? "finance?tab=payments" : "finance?tab=debts"} onClick={() => go?.(d.kind === "bill" ? "payments" : "debts")} className="flex items-start gap-2.5 py-2 hover:text-primary">{d.kind === "bill" ? <Clock aria-hidden className={cn("mt-0.5 size-4 shrink-0", d.state === "overdue" ? "text-bad" : "text-warn")} /> : <HandCoins aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />}<span className="min-w-0 flex-1">{d.kind === "bill" ? d.title : t(`Borç: ${name(d.to!)}`, `Debt to ${name(d.to!)}`)}<span className="block text-[13px] text-muted">{d.kind === "bill" ? `${dueText(d)}${r.members.length > 1 && d.by ? `, ${travelerName(d.by)}` : ""}` : d.waiting > 0 ? t(`${cash(d.waiting)} bildirildi, onay bekliyor`, `${cash(d.waiting)} reported, awaiting confirmation`) : t("Ortak harcamalardaki payı", "Share of common expenses")}</span></span><span className="text-right"><b className="num block">{billAmount(d)}</b>{d.kind === "bill" && d.state !== "pending" && <Badge tone={payTone[d.state]}>{payLabel(d.state, t)}</Badge>}</span></TripLink></li>)}</ul>}
                {r.owed.length > 0 && <><h3 className={cn(head, "mt-4")}>{t("Alacakları", "Gets back")}</h3><ul className="divide-y text-sm">{r.owed.map((o) => <li key={o.id} className="flex items-start gap-2.5 py-2"><HandCoins aria-hidden className="mt-0.5 size-4 shrink-0 text-good" /><span className="flex-1">{name(o.from)}{o.waiting > 0 && <span className="block text-[13px] text-muted">{t(`${cash(o.waiting)} bildirildi, onay bekliyor`, `${cash(o.waiting)} reported, awaiting confirmation`)}</span>}</span><b className="num">{cash(o.cents)}</b></li>)}</ul></>}</div>
            </div>}
          </li>
        );
      })}</ul>
      {unassigned.length > 0 && <div className="border-t bg-warn/8 px-5 py-4 sm:px-6"><h3 className="flex items-center gap-2 text-base"><UserRoundX aria-hidden className="size-5 text-warn" />{t("Kimin ödeyeceği belli değil", "Nobody is set to pay these")}</h3><ul className="mt-1 divide-y">{unassigned.map((d) => <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm"><span className="min-w-40 flex-1"><b className="font-medium">{d.title}</b><span className={cn("block text-[13px]", d.state === "overdue" ? "text-bad" : "text-muted")}>{dueText(d)}</span></span><b className="num">{billAmount(d)}</b>
        <select aria-label={t(`${d.title}: kim ödeyecek?`, `${d.title}: who pays?`)} value="" onChange={(e) => void act(sb().from("payments").update({ responsible_id: e.target.value }).eq("id", d.id), ["payments"], t("Ödeyecek kişi kaydedildi", "Saved who pays"))} className="h-10 rounded-control border bg-surface px-3"><option value="" disabled>{t("Kim ödeyecek?", "Who pays?")}</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></li>)}</ul></div>}
    </section>
  );
}
