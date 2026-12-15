"use client";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Clock, HandCoins, MessageCircle, Pencil, Receipt, Trash2, Undo2, X, MessagesSquare } from "lucide-react";
import { useState } from "react";
import { act } from "@/lib/data";
import { fmt, zonedNow } from "@/lib/dates";
import { useFinance, type Finance, type PaymentState } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { EXPENSE_CATS, PAYMENT_KINDS, options } from "@/lib/labels";
import { useMe } from "@/lib/me";
import { toCents, type Transfer } from "@/lib/money";
import { settlementText } from "@/lib/share";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { useDocs } from "@/lib/trip-data";
import type { Expense, Payment } from "@/lib/types";
import { cn, groupBy } from "@/lib/utils";
import { useOpenParam, useTab } from "../app-shell";
import { EntityForm } from "../entity-form";
import { flushNotifications } from "../group/talk";
import { Button } from "../ui/button";
import { Modal, useConfirm } from "../ui/dialog";
import { Input } from "../ui/input";
import { Avatar, Badge, Empty, Loading, Menu, Meter, Panel, SectionHead, Segmented } from "../ui/misc";
import { DocChip } from "./documents";
import { ExpenseDialog, type ExpenseDraft } from "./expense-dialog";
import { PayBoard, payLabel, payTone } from "./pay-board";

const TABS = ["summary", "expenses", "payments", "debts", "budget"] as const;
export function FinancePage() {
  const { t } = useI18n(), f = useFinance(), [tab, setTab] = useTab(TABS, "summary"), [draft, setDraft] = useState<ExpenseDraft | null>(null);
  useOpenParam("add", () => setDraft({}));
  return (
    <>
      <SectionHead title={t("Bütçe ve masraflar", "Budget and expenses")}><Button onClick={() => setDraft({})}><Receipt />{t("Harcama ekle", "Add expense")}</Button></SectionHead>
      <Segmented label={t("Bütçe bölümleri", "Money sections")} className="mb-5" value={tab} onChange={setTab} items={[{ value: "summary", label: t("Özet", "Summary") }, { value: "expenses", label: t("Harcamalar", "Expenses") }, { value: "payments", label: t("Ödemeler", "Payments") }, { value: "debts", label: t("Kim kime borçlu?", "Who owes whom?") }, { value: "budget", label: t("Bütçe planı", "Budget plan") }]} />
      {f.loading ? <Loading /> : tab === "summary" ? <Summary f={f} go={setTab} /> : tab === "expenses" ? <Expenses f={f} onEdit={setDraft} /> : tab === "payments" ? <Payments f={f} onPay={(payment) => setDraft({ payment })} onEdit={setDraft} /> : tab === "debts" ? <Debts f={f} /> : <Budget f={f} />}
      <ExpenseDialog draft={draft} onClose={() => setDraft(null)} />
    </>
  );
}

/** Total against budget, as one stacked bar: spent, still to pay, free. */
export function BudgetBar({ f }: { f: Finance }) {
  const { trip, people } = useTrip(), { t, money } = useI18n(), b = Number(trip.budget), pend = f.pending ?? 0, scale = Math.max(b, f.spent + pend, 1), free = b - f.spent - pend, c = trip.currency;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-muted">{t("Harcanan", "Spent")}</p><p className="num font-display text-4xl font-bold leading-none">{money(f.spent, c)}</p></div>{b > 0 && <p className="num text-right text-sm text-muted">{t("Toplam bütçe", "Total budget")}<b className="block text-base text-ink">{money(b, c)}</b></p>}</div>
      <div className="mt-4 flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={t(`Harcanan ${money(f.spent, c)}, bekleyen ${money(pend, c)}, bütçe ${money(b, c)}`, `Spent ${money(f.spent, c)}, pending ${money(pend, c)}, budget ${money(b, c)}`)}><i className="bg-primary transition-[width] duration-500" style={{ width: `${(f.spent / scale) * 100}%` }} />{pend > 0 && <i className="bg-[repeating-linear-gradient(135deg,var(--primary)_0_3px,transparent_3px_7px)] transition-[width] duration-500" style={{ width: `${(pend / scale) * 100}%` }} />}</div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4 [&_dd]:num [&_dd]:font-semibold [&_dt]:text-muted">
        <div><dt>{t("Bekleyen ödeme", "Still to pay")}</dt><dd>{f.pending === null ? t("Kur alınamadı", "No rate") : money(pend, c)}</dd></div>{b > 0 && <div><dt>{free < 0 ? t("Bütçe aşımı", "Over budget") : t("Kalan bütçe", "Left")}</dt><dd className={free < 0 ? "text-bad" : "text-good"}>{money(Math.abs(free), c)}</dd></div>}<div><dt>{t("Kişi başı harcama", "Spent per person")}</dt><dd>{money(f.perHead, c)}</dd></div>{b > 0 && people.length > 0 && <div><dt>{t("Kişi başı bütçe", "Budget per person")}</dt><dd>{money(b / people.length, c)}</dd></div>}</dl>
    </div>
  );
}
function Summary({ f, go }: { f: Finance; go: (tab: "payments" | "debts") => void }) {
  const { trip } = useTrip(), { t, l, money } = useI18n(), c = trip.currency, cats = Object.entries(f.byCat).sort((a, b) => b[1] - a[1]), max = Math.max(...cats.map((x) => x[1]), 1);
  return (
    <div className="grid items-start gap-5">
      <Panel><BudgetBar f={f} /></Panel>
      <PayBoard f={f} open go={go} />
      <Panel><h3 className="mb-4">{t("Nereye harcandı?", "Where it went")}</h3>{!cats.length ? <p className="text-sm text-muted">{t("İlk harcamayı eklediğinde burada görünür.", "Shown once you add the first expense.")}</p> : <ul className="grid gap-3">{cats.map(([k, v]) => { const C = EXPENSE_CATS[k] ?? EXPENSE_CATS.other; return <li key={k} title={`${C[l]}: ${money(v, c)}`}><div className="mb-1 flex items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2"><C.icon className="size-4 text-muted" />{C[l]}</span><span className="num"><b>{money(v, c)}</b> <span className="text-muted">%{Math.round((v / f.spent) * 100)}</span></span></div><div className="h-2.5"><div className="h-full rounded-r bg-primary" style={{ width: `${(v / max) * 100}%` }} /></div></li>; })}</ul>}</Panel>
    </div>
  );
}

function Expenses({ f, onEdit }: { f: Finance; onEdit: (d: ExpenseDraft) => void }) {
  const router = useRouter();
  const { trip, travelerName, isAdmin } = useTrip(), { uid } = useMe(), { t, l, money } = useI18n(), [who, setWho] = useState<"shared" | "personal">("shared"), [q, setQ] = useState(""), [cat, setCat] = useState(""), docs = useDocs().rows, confirm = useConfirm();
  const src = who === "shared" ? f.common : f.personal, list = src.filter((e) => (!cat || e.category === cat) && `${e.title} ${e.payee} ${e.note}`.toLocaleLowerCase(l).includes(q.toLocaleLowerCase(l))), byDay = Object.entries(groupBy(list, (e) => e.spent_on)).sort((a, b) => b[0].localeCompare(a[0]));
  const edit = (e: Expense) => onEdit({ expense: e, shares: f.shares.filter((s) => s.expense_id === e.id), payment: f.payments.find((p) => p.id === e.payment_id) });
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2"><Segmented label={t("Harcama türü", "Expense type")} value={who} onChange={setWho} items={[{ value: "shared", label: t("Ortak", "Shared") }, { value: "personal", label: t("Kişisel", "Personal") }]} /><Input type="search" aria-label={t("Harcamalarda ara", "Search expenses")} placeholder={t("Ara", "Search")} className="min-w-40 flex-1" value={q} onChange={(e) => setQ(e.target.value)} /><select aria-label={t("Kategori", "Category")} value={cat} onChange={(e) => setCat(e.target.value)} className="h-11 rounded-control border bg-surface px-3 text-sm"><option value="">{t("Tüm kategoriler", "All categories")}</option>{options(EXPENSE_CATS, l).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>
      {!list.length ? <Empty icon={Receipt} title={src.length ? t("Eşleşen harcama yok", "No matching expenses") : who === "shared" ? t("Henüz ortak harcama yok", "No shared expenses yet") : t("Kişisel harcaman yok", "No personal expenses")} body={who === "personal" ? t("Bu harcamaları yalnızca sen görürsün.", "Only you can see these.") : undefined} /> : byDay.map(([d, es]) => <section key={d} className="mb-5"><h3 className="mb-2 flex justify-between text-sm font-semibold text-muted"><span>{fmt(d, "d MMMM EEEE", l)}</span><span className="num">{money(es.reduce((s, e) => s + toCents(e.amount_base), 0) / 100, trip.currency)}</span></h3><Panel className="p-0 sm:p-0"><ul className="divide-y">{es.map((e) => { const C = EXPENSE_CATS[e.category] ?? EXPENSE_CATS.other, sh = f.shares.filter((s) => s.expense_id === e.id), rec = docs.filter((x) => x.expense_id === e.id); return <li key={e.id} className="flex items-start gap-3 p-3.5"><C.icon className="mt-1 size-5 shrink-0 text-accent" aria-label={C[l]} /><div className="min-w-0 flex-1"><p className="font-semibold">{e.title}</p><p className="text-sm text-muted">{e.is_personal ? e.payee : t(`${travelerName(e.paid_by)} ödedi, ${sh.length} kişiye bölündü`, `${travelerName(e.paid_by)} paid, split between ${sh.length}`)}{!e.is_personal && e.payee && `, ${e.payee}`}</p>{e.note && <p className="text-sm">{e.note}</p>}{rec.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1.5">{rec.map((x) => <DocChip key={x.id} d={x} />)}</div>}</div><p className="num text-right font-semibold">{money(e.amount_base, trip.currency)}{e.currency !== trip.currency && <span className="block text-[13px] font-normal text-muted">{money(e.amount, e.currency)}</span>}</p>
        {(e.created_by === uid || isAdmin) && <Menu label={t(`${e.title} için işlemler`, `Actions for ${e.title}`)} actions={[!e.is_personal && { label: t("Sohbette konuş", "Discuss in chat"), icon: MessagesSquare, onSelect: () => router.push(`/app/trips/${e.trip_id}/chat?ref=expense:${e.id}`) }, { label: t("Düzenle", "Edit"), icon: Pencil, onSelect: () => edit(e) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t(`${e.title} silinsin mi?`, `Delete ${e.title}?`), body: t("Borç hesapları yeniden yapılır.", "Balances are recalculated."), action: t("Sil", "Delete") })) await act(sb().from("expenses").delete().eq("id", e.id), ["expenses", "expense_shares"], t("Silindi", "Deleted")); } }]} />}</li>; })}</ul></Panel></section>)}
    </>
  );
}

function Payments({ f, onPay, onEdit }: { f: Finance; onPay: (p: PaymentState) => void; onEdit: (d: ExpenseDraft) => void }) {
  const { trip, people, travelerName, isAdmin } = useTrip(), { uid } = useMe(), { t, l, money } = useI18n(), [edit, setEdit] = useState<Partial<Payment> | null>(null), [show, setShow] = useState<"open" | "paid">("open"), confirm = useConfirm();
  const list = f.payments.filter((p) => (show === "paid") === (p.state === "paid"));
  async function save(v: Record<string, unknown>) {
    const { parts, ...b } = v;
    if (edit?.id) { if (await act(sb().from("payments").update(b).eq("id", edit.id), ["payments"], t("Kaydedildi", "Saved"))) setEdit(null); return; }
    const n = b.kind === "installment" ? Math.max(1, Math.min(36, Number(parts) || 1)) : 1, cents = toCents(Number(b.amount)), each = Math.floor(cents / n);
    const rows = Array.from({ length: n }, (_, i) => { const due = b.due_on ? new Date(`${b.due_on}T12:00:00Z`) : null; if (due && i) { const d = due.getUTCDate(); due.setUTCDate(1); due.setUTCMonth(due.getUTCMonth() + i); due.setUTCDate(Math.min(d, new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0)).getUTCDate()));  } return { ...b, trip_id: trip.id, title: n > 1 ? `${b.title} ${i + 1}/${n}` : b.title, amount: (each + (i < cents - each * n ? 1 : 0)) / 100, due_on: due ? due.toISOString().slice(0, 10) : null }; });
    if (await act(sb().from("payments").insert(rows), ["payments"], t("Ödeme planına eklendi", "Added to the payment plan"))) setEdit(null);
  }
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><Segmented label={t("Ödeme durumu", "Payment status")} value={show} onChange={setShow} items={[{ value: "open", label: t("Bekleyen", "To pay") }, { value: "paid", label: t("Ödenen", "Paid") }]} /><Button variant="outline" onClick={() => setEdit({})}>{t("Ödeme ya da taksit ekle", "Add payment or instalments")}</Button></div>
      {!list.length ? <Empty icon={Clock} title={show === "open" ? t("Bekleyen ödeme yok", "Nothing to pay") : t("Tamamlanan ödeme yok", "No completed payments")} body={show === "open" ? t("Otel kaporası, uçak bileti ya da taksitleri son tarihleriyle ekle. Zamanı yaklaşınca herkese haber verilir.", "Add deposits, tickets or instalments with due dates. Everyone is reminded in time.") : undefined} /> : <ul className="grid gap-3">{list.map((p) => <li key={p.id}><Panel><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3>{p.title}</h3><Badge tone={payTone[p.state]}>{payLabel(p.state, t)}</Badge>{p.kind !== "full" && <Badge>{PAYMENT_KINDS[p.kind][l]}</Badge>}</div><p className="mt-0.5 text-sm text-muted">{[p.payee, p.due_on && t(`Son gün ${fmt(p.due_on, "d MMMM yyyy", l)}`, `Due ${fmt(p.due_on, "d MMMM yyyy", l)}`), p.responsible_id && t(`Sorumlu: ${travelerName(p.responsible_id)}`, `In charge: ${travelerName(p.responsible_id)}`)].filter(Boolean).join(", ")}</p></div><p className="num text-right font-display text-xl font-bold">{money(p.amount, p.currency)}</p>
        <Menu label={t(`${p.title} için işlemler`, `Actions for ${p.title}`)} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: () => setEdit(p) }, (p.created_by === uid || isAdmin) && { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t(`${p.title} silinsin mi?`, `Delete ${p.title}?`), body: t("Bu ödeme için girilen harcamalar silinmez.", "Expenses already recorded for it are kept."), action: t("Sil", "Delete") })) await act(sb().from("payments").delete().eq("id", p.id), ["payments", "expenses"]); } }]} /></div>
        {p.paid > 0 && <div className="mt-3"><Meter label={t("Ödenen kısım", "Paid part")} value={p.paid} max={Number(p.amount)} tone="good" /><p className="num mt-1.5 flex justify-between text-sm text-muted"><span>{t("Ödenen", "Paid")} {money(p.paid, p.currency)}</span>{p.left > 0 && <span>{t("Kalan", "Left")} {money(p.left, p.currency)}</span>}</p></div>}
        {p.entries.length > 0 && <ul className="mt-2 text-sm">{p.entries.map((e) => <li key={e.id}><button onClick={() => (e.created_by === uid || isAdmin) && onEdit({ expense: e, shares: f.shares.filter((s) => s.expense_id === e.id), payment: p })} className="flex w-full items-center gap-2 py-1 text-left text-muted hover:text-ink"><Check className="size-3.5 text-good" />{fmt(e.spent_on, "d MMM", l)}, {travelerName(e.paid_by)}: <span className="num">{money(e.amount, e.currency)}</span></button></li>)}</ul>}{p.note && <p className="mt-2 text-sm">{p.note}</p>}
        {p.left > 0 && <Button size="sm" className="mt-3" onClick={() => onPay(p)}><CheckCircle2 />{t("Yapılan ödemeyi kaydet", "Record a payment")}</Button>}</Panel></li>)}</ul>}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? t("Ödemeyi düzenle", "Edit payment") : t("Planlanan ödeme", "Planned payment")} description={t("Ödenmesi gerekenleri takip eder. Para transferi yapmaz.", "Tracks what has to be paid. It does not transfer money.")}>{edit && <EntityForm initial={{ currency: trip.currency, kind: "full", category: "lodging", parts: 3, ...edit }} submit={t("Kaydet", "Save")} validate={(v) => (Number(v.amount) > 0 ? null : { amount: t("Tutarı gir.", "Enter the amount.") })}
        fields={[{ name: "title", label: t("Ne ödenecek?", "What has to be paid?"), type: "text", required: true, max: 150 }, { name: "amount", label: t("Toplam tutar", "Total amount"), type: "money", required: true }, { name: "kind", label: t("Ödeme türü", "Type"), type: "select", options: options(PAYMENT_KINDS, l), half: true }, { name: "category", label: t("Kategori", "Category"), type: "select", options: options(EXPENSE_CATS, l), half: true }, !edit.id && { name: "parts", label: t("Taksit sayısı", "Number of instalments"), type: "number", min: 1, half: true, show: (v) => v.kind === "installment" }, { name: "due_on", label: t("Son ödeme tarihi", "Due date"), type: "date", half: true, hint: edit.id ? undefined : t("Taksitler her ay aynı günde devam eder.", "Instalments repeat monthly.") }, { name: "responsible_id", label: t("Sorumlu kişi", "Person in charge"), type: "select", empty: t("Belli değil", "Not set"), options: people.map((p) => ({ value: p.id, label: p.name })), half: true }, { name: "payee", label: t("Kime ödenecek?", "Pay to"), type: "text" }, { name: "note", label: t("Not", "Note"), type: "textarea" }]} onSubmit={save} />}</Modal>
    </>
  );
}

function Debts({ f }: { f: Finance }) {
  const { trip, travelers, travelerAvatar, travelerName, isAdmin, myTraveler, group, parties } = useTrip(), { uid } = useMe(), { t, l, money } = useI18n(), [unit, setUnit] = useState<boolean | null>(null), byUnit = unit ?? parties.length > 0, [pay, setPay] = useState<Transfer | null>(null), confirm = useConfirm(), c = trip.currency;
  const rep = (id: string) => (parties.some((p) => p.id === id) ? travelers.find((x) => x.party_id === id && x.user_id && x.kind === "adult") ?? travelers.find((x) => x.party_id === id) : travelers.find((x) => x.id === id))?.id ?? id;
  const list = byUnit ? f.unitTransfers : f.transfers, name = byUnit ? f.unitName : travelerName, pend = f.settlements.filter((s) => s.status === "pending"), done = f.settlements.filter((s) => s.status !== "pending");
  const canAnswer = (to: string) => { const r = travelers.find((x) => x.id === to); return r?.user_id === uid || (!!r?.party_id && r.party_id === myTraveler?.party_id) || (!r?.user_id && isAdmin); };
  const answer = async (id: string, ok: boolean) => { if (await act(sb().rpc("respond_settlement", { p_id: id, p_accept: ok }), ["settlements"], ok ? t("Ödeme onaylandı", "Payment confirmed") : t("Reddedildi", "Rejected"))) flushNotifications(); };
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
      <div><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg">{t("En az transferle kapatın", "Settle with the fewest transfers")}</h3>{parties.length > 0 && <Segmented label={t("Gruplama", "Group by")} value={byUnit ? "unit" : "person"} onChange={(v) => setUnit(v === "unit")} items={[{ value: "person", label: t("Kişi", "Person") }, { value: "unit", label: t("Çift / aile", "Couple / family") }]} />}</div>
        {!list.length ? <Empty icon={CheckCircle2} title={f.common.length ? t("Hesaplar denk, kimsenin borcu yok", "All settled. Nobody owes anything.") : t("Henüz bölünecek harcama yok", "No shared expenses yet")} /> : <ul className="grid gap-3">{list.map((x) => { const waiting = pend.find((s) => s.from_traveler === rep(x.from) && s.to_traveler === rep(x.to)); return <li key={x.from + x.to} className="rounded-panel border bg-surface p-4"><div className="flex items-center gap-3"><Avatar name={name(x.from)} src={travelerAvatar(x.from)} /><p className="min-w-0 flex-1 leading-snug"><b>{name(x.from)}</b> {t("ödeyecek", "pays")}<br /><b>{name(x.to)}</b> {t("alacak", "receives")}</p><span className="num font-display text-2xl font-bold">{money(x.amount, c)}</span></div><div className="mt-3 flex flex-wrap items-center gap-2">{waiting ? <Badge tone="warn"><Clock />{t(`${money(waiting.amount, c)} onay bekliyor`, `${money(waiting.amount, c)} awaiting confirmation`)}</Badge> : <Button size="sm" onClick={() => setPay({ ...x, from: rep(x.from), to: rep(x.to) })}><HandCoins />{t("Ödendi olarak bildir", "Report as paid")}</Button>}</div></li>; })}</ul>}
        <p className="mt-3 text-sm text-muted">{t("Parayı kendi bankanla ya da elden gönder, sonra burada bildir. Alan kişi onaylayınca borç düşer.", "Send the money yourself, by bank or in cash, then report it here. The debt clears once the receiver confirms.")}</p>
        <Button asChild variant="outline" size="sm" className="mt-3"><a target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(settlementText({ trip, group: group?.name ?? "", list: list.map((x) => ({ from: name(x.from), to: name(x.to), amount: x.amount })), spent: f.spent, l }))}`}><MessageCircle />{t("Özeti WhatsApp'ta paylaş", "Share on WhatsApp")}</a></Button></div>
      <div className="grid gap-5">
        {pend.length > 0 && <Panel><h3 className="mb-3">{t("Onay bekleyenler", "Waiting for confirmation")}</h3><ul className="divide-y">{pend.map((s) => <li key={s.id} className="py-3 first:pt-0 last:pb-0"><p><b>{travelerName(s.from_traveler)}</b>, {t(`${travelerName(s.to_traveler)} kişisine`, `to ${travelerName(s.to_traveler)}`)} <b className="num">{money(s.amount, c)}</b></p><p className="text-[13px] text-muted">{fmt(s.paid_on, "d MMMM", l)}{s.note && `, ${s.note}`}</p><div className="mt-2 flex gap-2">{canAnswer(s.to_traveler) && <><Button size="sm" onClick={() => void answer(s.id, true)}><Check />{t("Aldım", "Received")}</Button><Button size="sm" variant="outline" onClick={() => void answer(s.id, false)}><X />{t("Almadım", "Not received")}</Button></>}{s.created_by === uid && <Button size="sm" variant="ghost" onClick={() => void act(sb().from("settlements").delete().eq("id", s.id), ["settlements"])}><Undo2 />{t("Geri çek", "Withdraw")}</Button>}</div></li>)}</ul></Panel>}
        <Panel><h3 className="mb-3">{t("Ödeme geçmişi", "Payment history")}</h3>{!done.length ? <p className="text-sm text-muted">{t("Onaylanan ödemeler burada görünür.", "Confirmed payments appear here.")}</p> : <ul className="grid gap-2.5">{done.map((s) => <li key={s.id} className="flex items-center gap-3 text-sm"><span className="flex-1">{travelerName(s.from_traveler)} – {travelerName(s.to_traveler)}<span className="block text-[13px] text-muted">{fmt(s.paid_on, "d MMM yyyy", l)}</span></span><b className="num">{money(s.amount, c)}</b><Badge tone={s.status === "confirmed" ? "good" : "bad"}>{s.status === "confirmed" ? t("Onaylandı", "Confirmed") : t("Reddedildi", "Rejected")}</Badge>{(isAdmin || (s.created_by === uid && s.status === "rejected")) && <Button variant="ghost" size="iconSm" aria-label={t("Kaydı sil", "Delete record")} onClick={async () => { if (await confirm({ title: t("Ödeme kaydı silinsin mi?", "Delete this payment record?"), body: t("Borç yeniden ortaya çıkar.", "The debt will reappear."), action: t("Sil", "Delete") })) await act(sb().from("settlements").delete().eq("id", s.id), ["settlements"]); }}><Trash2 /></Button>}</li>)}</ul>}</Panel>
      </div>
      <Modal open={!!pay} onOpenChange={(o) => !o && setPay(null)} title={t("Ödemeyi bildir", "Report a payment")} description={t("Parayı zaten gönderdiysen kaydet. Uygulama transfer yapmaz.", "Record it once you have sent the money. The app does not transfer anything.")}>{pay && <EntityForm initial={{ amount: pay.amount, paid_on: zonedNow(trip.timezone).day, from_traveler: pay.from, to_traveler: pay.to }} submit={t("Bildir", "Report")} validate={(v): Record<string, string> | null => (v.from_traveler === v.to_traveler ? { to_traveler: t("Farklı bir kişi seç.", "Choose someone else.") } : Number(v.amount) > 0 ? null : { amount: t("Tutarı gir.", "Enter the amount.") })}
        fields={[{ name: "from_traveler", label: t("Ödeyen", "From"), type: "select", options: travelers.map((x) => ({ value: x.id, label: x.name })), half: true }, { name: "to_traveler", label: t("Alan", "To"), type: "select", options: travelers.map((x) => ({ value: x.id, label: x.name })), half: true }, { name: "amount", label: t(`Tutar (${c})`, `Amount (${c})`), type: "number", step: 0.01, required: true, half: true }, { name: "paid_on", label: t("Tarih", "Date"), type: "date", required: true, half: true }, { name: "note", label: t("Not", "Note"), type: "text", max: 300, placeholder: t("Havale, nakit", "Bank transfer, cash") }]}
        onSubmit={async (v) => { if (await act(sb().from("settlements").insert({ ...v, trip_id: trip.id }), ["settlements"], t("Bildirildi, onay bekleniyor", "Reported, awaiting confirmation"))) { setPay(null); flushNotifications(); } }} />}</Modal>
    </div>
  );
}

function Budget({ f }: { f: Finance }) {
  const { trip, people } = useTrip(), { t, l, money } = useI18n(), c = trip.currency, plan = new Map(f.budgets.map((b) => [b.category, Number(b.amount)])), total = [...plan.values()].reduce((a, b) => a + b, 0), max = Math.max(1, ...Object.keys(EXPENSE_CATS).map((k) => Math.max(plan.get(k) ?? 0, f.byCat[k] ?? 0)));
  const save = (category: string, raw: string) => { const n = Math.max(0, Number(raw) || 0); if (n === (plan.get(category) ?? 0)) return; const q = sb().from("trip_budgets"); void act(n ? q.upsert({ trip_id: trip.id, category, amount: n }) : q.delete().eq("trip_id", trip.id).eq("category", category), ["trip_budgets"]); };
  return (
    <Panel><div className="mb-4 flex flex-wrap items-baseline justify-between gap-2"><h3>{t("Tahmin ve gerçekleşen", "Estimate and actual")}</h3><p className="text-sm text-muted">{t(`Plan toplamı ${money(total, c)}`, `Planned total ${money(total, c)}`)}{people.length > 0 && t(`, kişi başı ${money(total / people.length, c)}`, `, ${money(total / people.length, c)} per person`)}</p></div>
      {Number(trip.budget) > 0 && total > Number(trip.budget) && <p className="mb-4 rounded-xl bg-warn/12 px-3 py-2 text-sm text-warn">{t(`Plan, toplam bütçeyi ${money(total - Number(trip.budget), c)} aşıyor.`, `The plan exceeds the total budget by ${money(total - Number(trip.budget), c)}.`)}</p>}
      <ul className="grid gap-5">{Object.entries(EXPENSE_CATS).map(([k, C]) => { const p = plan.get(k) ?? 0, a = f.byCat[k] ?? 0, over = p > 0 && a > p; return <li key={k} className="grid items-center gap-x-4 gap-y-1.5 sm:grid-cols-[10rem_1fr_9rem]"><label htmlFor={`b-${k}`} className="flex items-center gap-2 text-sm font-medium"><C.icon className="size-4 text-muted" />{C[l]}</label><div className="order-3 sm:order-none"><div className="relative h-3 rounded-r bg-raised/60" role="img" aria-label={t(`Gerçekleşen ${money(a, c)}, plan ${money(p, c)}`, `Actual ${money(a, c)}, planned ${money(p, c)}`)}><div className={cn("h-full rounded-r", over ? "bg-bad" : "bg-primary")} style={{ width: `${(a / max) * 100}%` }} />{p > 0 && <i className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `calc(${(p / max) * 100}% - 1px)` }} />}</div><p className="num mt-1 text-[13px] text-muted">{t("Gerçekleşen", "Actual")} {money(a, c)}{over && <span className="font-semibold text-bad">, {t(`${money(a - p, c)} aşıldı`, `${money(a - p, c)} over`)}</span>}</p></div><Input id={`b-${k}`} key={p} type="number" min={0} step="0.01" inputMode="decimal" className="num text-right" defaultValue={p || ""} placeholder={t("Tahmin", "Estimate")} onBlur={(e) => save(k, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></li>; })}</ul>
      <p className="mt-4 text-[13px] text-muted">{t("Dikey çizgi tahmini, çubuk gerçekleşen harcamayı gösterir. Tahminleri grup girer.", "The vertical line marks the estimate, the bar shows actual spending. Estimates are entered by the group.")}</p></Panel>
  );
}
