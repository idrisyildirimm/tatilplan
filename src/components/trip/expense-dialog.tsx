"use client";
import { Camera, Paperclip, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { act, api, explain, invalidate } from "@/lib/data";
import { fmt, zonedNow } from "@/lib/dates";
import { useRates, type PaymentState } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { EXPENSE_CATS } from "@/lib/labels";
import { CURRENCIES, round2, splitByParty, splitEqual, toBase, toCents, type Currency, type Share } from "@/lib/money";
import { isNetworkError, queueExpense } from "@/lib/outbox";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import type { Expense, ExpenseShare } from "@/lib/types";
import { PeoplePicker } from "../entity-form";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";
import { Field, Input, Select, Textarea } from "../ui/input";
import { Segmented, Toggle } from "../ui/misc";
import { DOC_ACCEPT, uploadDoc } from "./documents";

export interface ExpenseDraft { expense?: Expense; shares?: ExpenseShare[]; payment?: PaymentState; prefill?: { title: string; category: string; note?: string }; onSaved?: (id: string) => void | Promise<void> }
/** A record of money that was already spent. Nothing here moves money. */
export function ExpenseDialog({ draft, onClose }: { draft: ExpenseDraft | null; onClose: () => void }) {
  const { t } = useI18n();
  return <Modal open={!!draft} onOpenChange={(o) => !o && onClose()} title={draft?.expense ? t("Harcamayı düzenle", "Edit expense") : draft?.payment ? t(`${draft.payment.title}: yapılan ödeme`, `${draft.payment.title}: record a payment`) : t("Harcama ekle", "Add an expense")} description={t("Bu yalnızca bir kayıttır, para transferi yapılmaz.", "This is only a record. No money is transferred.")}>{draft && <Form {...draft} onClose={onClose} />}</Modal>;
}
function Form({ expense: e, shares: old, payment: p, prefill, onSaved, onClose }: ExpenseDraft & { onClose: () => void }) {
  const { trip, people, travelers, myTraveler } = useTrip(), { t, l, money } = useI18n(), rates = useRates(), hasParties = people.some((x) => x.party_id);
  const [amount, setAmount] = useState(String(e?.amount ?? (p ? p.left : ""))), [cur, setCur] = useState<Currency>(e?.currency ?? p?.currency ?? trip.currency), [rate, setRate] = useState<string | null>(e ? String(e.rate) : null);
  const [title, setTitle] = useState(e?.title ?? p?.title ?? prefill?.title ?? ""), [cat, setCat] = useState(e?.category ?? p?.category ?? prefill?.category ?? "food"), [date, setDate] = useState(e?.spent_on ?? zonedNow(trip.timezone).day), [payer, setPayer] = useState(e?.paid_by ?? p?.responsible_id ?? (people.some((x) => x.id === myTraveler?.id) ? myTraveler!.id : people[0]?.id ?? ""));
  const [personal, setPersonal] = useState(e?.is_personal ?? false), [mode, setMode] = useState<Expense["split_mode"]>(e?.split_mode ?? "equal"), [who, setWho] = useState<string[]>(old?.length ? old.filter((s) => Number(s.amount_base) > 0).map((s) => s.traveler_id) : people.map((x) => x.id));
  const [custom, setCustom] = useState<Record<string, string>>(Object.fromEntries((old ?? []).map((s) => [s.traveler_id, String(s.amount_base)]))), [payee, setPayee] = useState(e?.payee ?? p?.payee ?? ""), [note, setNote] = useState(e?.note ?? prefill?.note ?? ""), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState<Record<string, string>>({});
  // people who have shares but are no longer in the trip must stay editable
  const pool = travelers.filter((x) => people.some((y) => y.id === x.id) || old?.some((s) => s.traveler_id === x.id) || x.id === e?.paid_by);
  const market = rates.rate(cur, trip.currency), r = cur === trip.currency ? 1 : Number((rate ?? (market ? market.toFixed(6) : "")).replace(",", ".")), amt = round2(Number(amount.replace(",", "."))), base = amt > 0 && r > 0 ? toBase(amt, r) : 0;
  const shares: Share[] = personal ? [] : mode === "equal" ? splitEqual(base, pool.filter((x) => who.includes(x.id)).map((x) => x.id)) : mode === "party" ? splitByParty(base, pool.filter((x) => who.includes(x.id))) : pool.map((x) => ({ traveler_id: x.id, amount: round2(Number((custom[x.id] ?? "0").replace(",", ".")) || 0) })).filter((x) => x.amount > 0);
  const left = round2(base - shares.reduce((s, x) => s + x.amount, 0));
  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    const x: Record<string, string> = {};
    if (!(amt > 0)) x.amount = t("Tutarı gir.", "Enter the amount."); if (!title.trim()) x.title = t("Ne için harcandığını yaz.", "Say what it was for."); if (!(r > 0)) x.rate = t("Kur gir.", "Enter a rate."); if (amt > 0 && r > 0 && base <= 0) x.amount = t("Tutar çok küçük.", "The amount is too small.");
    if (p && !e && toCents(amt) > toCents(p.left)) x.amount = t(`Kalan tutar ${money(p.left, p.currency)}.`, `Only ${money(p.left, p.currency)} is left.`);
    if (!personal && !payer) x.payer = t("Ödeyeni seç.", "Choose who paid."); if (!personal && (!shares.length || toCents(left) !== 0)) x.split = mode === "custom" ? t(`Paylar toplamı ${money(base, trip.currency)} olmalı. Fark: ${money(left, trip.currency)}`, `Shares must total ${money(base, trip.currency)}. Difference: ${money(left, trip.currency)}`) : t("En az bir kişi seç.", "Choose at least one person.");
    if (file && file.size > 20 * 1024 * 1024) x.file = t("Dosya 20 MB'tan büyük olamaz.", "The file cannot exceed 20 MB.");
    setErr(x); if (Object.keys(x).length) return;
    setBusy(true);
    const payload = { id: e?.id ?? null, trip_id: trip.id, payment_id: personal ? null : e?.payment_id ?? p?.id ?? null, title: title.trim(), payee: payee.trim(), category: cat, amount: amt, currency: cur, rate: r.toFixed(8), spent_on: date, paid_by: personal ? null : payer, is_personal: personal, split_mode: mode, note: note.trim(), shares };
    const { data, error } = await sb().rpc("save_expense", { p: payload });
    if (error && isNetworkError(error.message) && !onSaved) {
      queueExpense(payload); setBusy(false); onClose();
      toast.success(t("İnternet yok. Harcama bu telefonda saklandı, bağlantı gelince kendiliğinden kaydedilecek.", "You are offline. The expense is kept on this phone and will be saved when the connection returns."), { description: file ? t("Fiş fotoğrafı saklanamadı; bağlantı gelince harcamayı açıp yeniden ekle.", "The receipt photo could not be kept; add it again once you are online.") : undefined });
      return;
    }
    if (error) { toast.error(explain(error.message)); setBusy(false); return; }
    if (file) await act(uploadDoc({ file, title: t(`${title.trim()} dekontu`, `Receipt: ${title.trim()}`), kind: "receipt", visibility: personal ? "private" : "group", group_id: trip.group_id, trip_id: trip.id, link: { expense_id: data as string } }), ["documents"]);
    await onSaved?.(data as string);
    toast.success(t("Harcama kaydedildi", "Expense saved")); await invalidate("expenses", "expense_shares"); onClose();
  }
  const [scan, setScan] = useState<"idle" | "busy" | "done">("idle");
  // a photo of the receipt fills the form; the person checks it before saving, and the photo is attached as the receipt
  async function read(f: File | undefined) {
    if (!f) return;
    setScan("busy"); setFile(f);
    try {
      const r = await api<{ is_receipt: boolean; merchant: string | null; title: string | null; total: number | null; currency: Currency | null; date: string | null; category: string | null }>("/api/ai/receipt", { trip_id: trip.id, image: await shrink(f), locale: l });
      if (!r.is_receipt) { toast.error(t("Bu fotoğrafta bir fiş bulunamadı. Fişi düz ve net çekip tekrar dene.", "No receipt found in this photo. Take a flat, sharp photo and try again.")); setScan("idle"); return; }
      if (r.total) setAmount(String(r.total)); if (r.currency) setCur(r.currency); if (r.title || r.merchant) setTitle((r.title ?? r.merchant)!); if (r.merchant) setPayee(r.merchant);
      if (r.date && r.date <= zonedNow(trip.timezone).day) setDate(r.date); if (r.category && r.category in EXPENSE_CATS) setCat(r.category);
      setScan("done");
      if (!r.total) toast.info(t("Toplam tutar okunamadı, elle gir.", "The total could not be read. Enter it yourself."));
    } catch (x) { toast.error(explain((x as Error).message)); setScan("idle"); }
  }
  const errs = Object.values(err).filter(Boolean);
  return (
    <form onSubmit={save} noValidate className="grid grid-cols-2 gap-x-3 gap-y-4">
      {!e && <div className="col-span-2">
        <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-panel border border-dashed border-primary/40 bg-primary/6 px-3.5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/10 ${scan === "busy" ? "pointer-events-none opacity-70" : ""}`}>
          {scan === "busy" ? <Sparkles className="size-5 shrink-0 animate-pulse" /> : <Camera className="size-5 shrink-0" />}
          <span className="grid">{scan === "busy" ? t("Fiş okunuyor…", "Reading the receipt…") : scan === "done" ? t("Fiş okundu. Bilgileri kontrol edip kaydet.", "Receipt read. Check the details, then save.") : t("Fişin fotoğrafını çek, formu doldurayım", "Snap the receipt to fill in the form")}
            <span className="text-[12px] font-normal text-muted">{t("Yapay zekâ okur, yanlış olabilir. Fiş dekont olarak da eklenir.", "Read by AI and may be wrong. The photo is attached as the receipt.")}</span></span>
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t("Fiş fotoğrafı", "Receipt photo")} disabled={scan === "busy"} onChange={(x) => { void read(x.target.files?.[0]); x.target.value = ""; }} />
        </label></div>}
      <Field label={t("Tutar", "Amount")} error={err.amount} className="col-span-2">{(a) => <div className="flex"><Input {...a} autoFocus inputMode="decimal" type="number" step="0.01" min={0} value={amount} onChange={(x) => setAmount(x.target.value)} className="num h-14 rounded-r-none font-display text-2xl font-bold sm:text-2xl" placeholder="0" /><Select aria-label={t("Para birimi", "Currency")} disabled={!!(p || e?.payment_id)} value={cur} onChange={(x) => { setCur(x.target.value as Currency); setRate(null); }} className="h-14 w-28 rounded-l-none border-l-0 bg-raised">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></div>}</Field>
      {cur !== trip.currency && <Field className="col-span-2" label={t(`Kur: 1 ${cur} kaç ${trip.currency}?`, `Rate: 1 ${cur} in ${trip.currency}`)} error={err.rate} hint={[base > 0 && `${money(base, trip.currency)}`, rate === null && rates.date ? t(`Avrupa Merkez Bankası, ${fmt(rates.date, "d MMM yyyy", l)}. Ödediğin kur farklıysa değiştir.`, `European Central Bank, ${fmt(rates.date, "d MMM yyyy", l)}. Change it if you paid a different rate.`) : ""].filter(Boolean).join(". ")}>{(a) => <Input {...a} type="number" step="any" min={0} inputMode="decimal" className="num" value={rate ?? (market ? market.toFixed(6) : "")} onChange={(x) => setRate(x.target.value)} />}</Field>}
      <Field label={t("Ne için?", "What for?")} error={err.title} className="col-span-2">{(a) => <Input {...a} value={title} maxLength={160} onChange={(x) => setTitle(x.target.value)} placeholder={t("Akşam yemeği", "Dinner")} />}</Field>
      <fieldset className="col-span-2"><legend className="mb-1.5 text-sm font-medium">{t("Kategori", "Category")}</legend><div className="scroll-x flex gap-2">{Object.entries(EXPENSE_CATS).map(([k, c]) => <button key={k} type="button" aria-pressed={cat === k} onClick={() => setCat(k)} className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm ${cat === k ? "border-primary bg-primary text-primary-fg" : "hover:bg-raised"}`}><c.icon className="size-4" />{c[l]}</button>)}</div></fieldset>
      {!p && !e?.payment_id && <div className="col-span-2"><Toggle label={t("Kişisel harcama", "Personal expense")} hint={t("Yalnızca sen görürsün, gruba bölünmez.", "Only you see it. It is not split.")} checked={personal} onChange={setPersonal} /></div>}
      {!personal && <Field label={t("Kim ödedi?", "Who paid?")} error={err.payer}>{(a) => <Select {...a} value={payer} onChange={(x) => setPayer(x.target.value)}><option value="">{t("Seç", "Choose")}</option>{pool.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>}
      <Field label={t("Tarih", "Date")}>{(a) => <Input {...a} type="date" required value={date} onChange={(x) => setDate(x.target.value || date)} />}</Field>
      {!personal && <div className="col-span-2 grid gap-3 rounded-panel bg-raised/60 p-3.5"><Segmented label={t("Nasıl bölünsün?", "How to split")} value={mode} onChange={(m) => { if (m === "custom" && !Object.keys(custom).length) setCustom(Object.fromEntries(shares.map((s) => [s.traveler_id, String(s.amount)]))); setMode(m); }} items={[{ value: "equal", label: t("Eşit", "Equally") }, ...(hasParties || mode === "party" ? [{ value: "party" as const, label: t("Çift / aile başına", "Per couple / family") }] : []), { value: "custom", label: t("Özel", "Custom") }]} />
        {mode !== "custom" ? <><PeoplePicker label={t("Kimler arasında?", "Between whom?")} people={pool} value={who} onChange={setWho} />{shares.length > 0 && <p className="text-sm text-muted">{mode === "equal" ? t(`Kişi başı ${money(shares[0].amount, trip.currency)}`, `${money(shares[0].amount, trip.currency)} each`) : shares.map((s) => `${pool.find((x) => x.id === s.traveler_id)?.name.split(" ")[0]} ${money(s.amount, trip.currency)}`).join(", ")}</p>}</>
          : <div className="grid gap-2">{pool.map((x) => <label key={x.id} className="flex items-center justify-between gap-3 text-sm">{x.name}<Input type="number" step="0.01" min={0} inputMode="decimal" className="num w-36 text-right" value={custom[x.id] ?? ""} placeholder="0" onChange={(v) => setCustom({ ...custom, [x.id]: v.target.value })} /></label>)}<p aria-live="polite" className={`text-sm ${toCents(left) === 0 ? "text-good" : "text-warn"}`}>{toCents(left) === 0 ? t("Toplam tutuyor", "Adds up") : t(`Dağıtılmamış: ${money(left, trip.currency)}`, `Not assigned: ${money(left, trip.currency)}`)}</p></div>}
        {err.split && <p className="text-[13px] text-bad">{err.split}</p>}</div>}
      <details className="col-span-2" open={!!(e?.note || e?.payee) || undefined}><summary className="text-sm font-semibold text-primary">{t("Alıcı, not ve dekont", "Payee, note and receipt")}</summary><div className="mt-3 grid gap-4"><Field label={t("Kime ödendi?", "Paid to")}>{(a) => <Input {...a} value={payee} maxLength={160} onChange={(x) => setPayee(x.target.value)} />}</Field><Field label={t("Not", "Note")}>{(a) => <Textarea {...a} value={note} maxLength={2000} onChange={(x) => setNote(x.target.value)} />}</Field>
        <label className="flex h-11 cursor-pointer items-center gap-2 rounded-control border border-dashed px-3.5 text-sm font-medium hover:bg-raised"><Paperclip className="size-4" /><span className="truncate">{file?.name ?? t("Dekont ya da fiş ekle (PDF, fotoğraf)", "Attach a receipt (PDF or photo)")}</span><input type="file" accept={DOC_ACCEPT} className="sr-only" onChange={(x) => setFile(x.target.files?.[0] ?? null)} /></label>{err.file && <p className="text-[13px] text-bad">{err.file}</p>}</div></details>
      <div className="sticky -bottom-5 z-10 col-span-2 -mx-5 -mb-5 bg-surface px-5 pb-5 pt-3">{errs.length > 0 && <p role="alert" className="mb-2 text-sm text-bad">{errs[0]}</p>}<Button type="submit" busy={busy} className="w-full">{t("Kaydet", "Save")}</Button></div>
    </form>
  );
}

/** Phone photos are large; 1600 px JPEG is plenty to read a receipt and keeps the upload small. */
async function shrink(f: File): Promise<string> {
  const img = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); img.close();
  return c.toDataURL("image/jpeg", 0.85);
}
