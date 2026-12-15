"use client";
import { VoiceButton } from "../voice";
import { Bot, Check, Plus, Send, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { act, api, explain, useTable } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { EXPENSE_CATS, PLACE_CATS, TASK_KINDS } from "@/lib/labels";
import { sb } from "@/lib/supabase/client";
import { safeUrl } from "@/lib/utils";
import { useTrip } from "@/lib/trip";
import { useReadiness } from "@/lib/trip-data";
import type { AiItem, AiSuggestion } from "@/lib/types";
import { Button } from "../ui/button";
import { Textarea } from "../ui/input";
import { Badge, Panel, SectionHead } from "../ui/misc";
import { TripLink } from "./link";
import { ReadyList } from "./overview";

export function Assistant() {
  const { trip, people } = useTrip(), { t, l, money } = useI18n(), [q, setQ] = useState(""), [busy, setBusy] = useState(false), [noKey, setNoKey] = useState(false), f = useFinance(), ready = useReadiness(f);
  const { rows } = useTable<AiSuggestion>("ai_suggestions", { trip_id: trip.id }, { order: "created_at", desc: true, limit: 20 });
  const ask = async (prompt: string) => {
    if (prompt.trim().length < 3 || busy) return;
    setBusy(true);
    try { await api("/api/ai", { trip_id: trip.id, prompt, locale: l }); setQ(""); await act(Promise.resolve({ error: null }), ["ai_suggestions"]); } catch (e) { const m = (e as Error).message; if (m === "ai_not_configured") setNoKey(true); else toast.error(explain(m)); }
    setBusy(false);
  };
  const ideas = [t("Bütçemize uygun günlük program öner", "Suggest a daily programme within our budget"), t("Bütçemize uygun alternatif şehirler öner", "Suggest alternative cities for our budget"), t("Gidilecek restoran, plaj ve müzeler öner", "Suggest restaurants, beaches and museums"), t("Otelimize yakın yerleri uzaklıklarıyla öner", "Suggest places near our hotel, with distances"), t("Merkeze yakın otel seçenekleri öner", "Suggest hotels close to the centre"), t("Toplam maliyeti kategorilere göre tahmin et", "Estimate the total cost by category"), t("En uygun ulaşım ve günlük rota nasıl olmalı?", "What transport and daily routes suit us best?"), t("Eksik hazırlıklarımız neler?", "What are we still missing?")];
  const plan = f.budgets.reduce((s, b) => s + Number(b.amount), 0);
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
      <div><SectionHead title={t("Tatil asistanı", "Trip assistant")} />
        <Panel><form onSubmit={(e) => { e.preventDefault(); void ask(q); }}><Textarea aria-label={t("Asistana sor", "Ask the assistant")} value={q} maxLength={1500} onChange={(e) => setQ(e.target.value)} placeholder={t("Çocuklu bir aile için yarım günlük sakin bir plan öner", "Suggest a calm half-day plan for a family with children")} /><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-[13px] text-muted">{t("Öneriler sen onaylamadan plana eklenmez. Fiyatlar tahmindir.", "Nothing is added without your approval. Prices are estimates.")}</p><span className="flex gap-2"><VoiceButton value={q} onText={setQ} onDone={(x) => { if (!busy) void ask(x); }} /><Button type="submit" busy={busy} disabled={q.trim().length < 3}>{!busy && <Send />}{busy ? t("Düşünüyor", "Thinking") : t("Sor", "Ask")}</Button></span></div></form>
          <div className="mt-4 flex flex-wrap gap-2">{ideas.map((x) => <button key={x} disabled={busy} onClick={() => void ask(x)} className="rounded-full border px-3 py-1.5 text-left text-sm hover:bg-raised disabled:opacity-50">{x}</button>)}</div></Panel>
        {noKey && <div role="status" className="mt-4 rounded-panel border border-warn bg-warn/10 p-4 text-sm"><b>{t("Yapay zekâ henüz bağlı değil.", "The AI is not connected yet.")}</b> {t("Site yöneticisi Yönetim paneli içindeki API ayarlarına bir Anthropic anahtarı ekleyince açılır. O zamana kadar yandaki hazırlık ve bütçe kontrolü kendi kayıtlarınızla çalışır.", "It starts working once the site admin adds an Anthropic key under API settings. Until then, the readiness and budget check on this page works from your own records.")}</div>}
        <div className="mt-5 grid gap-5">{rows.map((s) => <Answer key={s.id} s={s} />)}</div></div>
      <div className="grid gap-5"><Panel><h3 className="mb-3">{t("Eksik hazırlıklar", "Still missing")}</h3><ReadyList items={ready} /></Panel>
        <Panel><h3 className="mb-2">{t("Bütçe kontrolü", "Budget check")}</h3><p className="text-sm">{plan > 0 ? <>{t("Kategori planınız", "Your category plan is")} <b className="num">{money(plan, trip.currency)}</b>{people.length > 0 && <>, {t("kişi başı", "per person")} <b className="num">{money(plan / people.length, trip.currency)}</b></>}. {Number(trip.budget) > 0 && (plan > Number(trip.budget) ? t(`Toplam bütçeyi ${money(plan - Number(trip.budget), trip.currency)} aşıyor.`, `It exceeds the total budget by ${money(plan - Number(trip.budget), trip.currency)}.`) : t(`Bütçede ${money(Number(trip.budget) - plan, trip.currency)} pay kalıyor.`, `${money(Number(trip.budget) - plan, trip.currency)} of the budget is unassigned.`))}</> : t("Kategori bazında tahmin girerseniz burada toplamı ve aşımı görürsünüz.", "Enter estimates by category to see totals and overruns here.")}</p><TripLink to="finance?tab=budget" className="mt-2 inline-block text-sm font-semibold text-primary">{t("Bütçe planını aç", "Open the budget plan")}</TripLink></Panel></div>
    </div>
  );
}
function Answer({ s }: { s: AiSuggestion }) {
  const { trip } = useTrip(), { t, l, money } = useI18n(), [busy, setBusy] = useState<number | null>(null);
  const names = { activity: t("Aktivite", "Activity"), place: t("Mekân", "Place"), hotel: t("Otel", "Hotel"), task: t("Görev", "Task"), destination: t("Şehir", "City"), budget: t("Bütçe", "Budget") };
  async function add(i: AiItem) {
    const base = { trip_id: trip.id }, note = [i.detail, t("Asistan önerisi, gitmeden önce doğrula.", "Assistant suggestion, check before you go.")].filter(Boolean).join("\n"), cat = (m: object) => (i.category in m ? i.category : "other");
    switch (i.type) {
      case "activity": return act(sb().from("activities").insert({ ...base, title: i.title, day: i.day ?? trip.start_date, start_time: i.start_time, end_time: i.end_time, place_name: i.place ?? "", category: cat(PLACE_CATS), cost: i.cost ?? 0, cost_is_estimate: true, currency: trip.currency, notes: note, source: "ai" }), ["activities"]);
      case "place": { const r = i.real; return act(sb().from("places").insert({ ...base, name: i.place ?? i.title, category: cat(PLACE_CATS), address: r?.address || [i.city, i.country].filter(Boolean).join(", "), price_range: i.cost ? t(`Tahmini ${money(i.cost, trip.currency)}`, `Est. ${money(i.cost, trip.currency)}`) : null, notes: note, ...(r ? { source: "osm", source_id: i.source_id, source_url: r.source_url, lat: r.lat, lng: r.lng, website: r.website, booking_url: r.booking_url, phone: r.phone, opening_hours: r.opening_hours, photo_url: r.photo_url, photo_credit: r.photo_credit } : {}) }), ["places"]); }
      case "hotel": { const r = i.real; return act(sb().from("hotels").insert({ ...base, name: (i.place ?? i.title).slice(0, 160), address: r?.address || [i.city, i.country].filter(Boolean).join(", "), lat: r?.lat ?? null, lng: r?.lng ?? null, phone: r?.phone ?? null, booking_url: safeUrl(r?.booking_url ?? r?.website ?? null) ?? null, currency: trip.currency, total_price: 0, notes: note }), ["hotels"]); }
      case "task": return act(sb().from("tasks").insert({ ...base, title: i.title, kind: cat(TASK_KINDS) }), ["tasks"]);
      case "destination": return act(sb().from("trip_destinations").insert({ ...base, city: i.city ?? i.title, country: i.country ?? "", status: "candidate", est_cost: i.cost, pros: i.detail }), ["trip_destinations"]);
      case "budget": return act(sb().from("trip_budgets").upsert({ ...base, category: cat(EXPENSE_CATS), amount: i.cost ?? 0 }), ["trip_budgets"]);
    }
  }
  const accept = async (idx: number[]) => { const ok: number[] = []; for (const n of idx) { setBusy(n); if (await add(s.items[n])) ok.push(n); } setBusy(null); if (ok.length) { await act(sb().from("ai_suggestions").update({ accepted: [...s.accepted, ...ok] }).eq("id", s.id), ["ai_suggestions"]); toast.success(t(`${ok.length} öneri eklendi`, `${ok.length} added`)); } };
  const open = s.items.map((_, i) => i).filter((i) => !s.accepted.includes(i));
  return (
    <article><p className="mb-2 ml-auto w-fit max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 text-primary-fg">{s.prompt}</p><Panel><p className="flex gap-3"><Bot className="mt-0.5 size-5 shrink-0 text-accent" /><span className="whitespace-pre-wrap">{s.reply}</span></p>
      {s.items.length > 0 && <><ul className="mt-4 divide-y border-t">{s.items.map((i, n) => <li key={n} className="flex items-start gap-3 py-3"><div className="min-w-0 flex-1"><p className="font-semibold">{i.title}</p><p className="text-sm text-muted">{i.detail}</p><div className="mt-1.5 flex flex-wrap gap-1.5"><Badge>{names[i.type]}</Badge>{i.real && <Badge tone="good">{t(`${i.real.km.toLocaleString(l)} km, gerçek konum`, `${i.real.km.toLocaleString(l)} km, real location`)}</Badge>}{i.day && <Badge>{fmt(i.day, "d MMM", l)}{i.start_time && ` ${i.start_time}`}</Badge>}{i.place && <Badge>{i.place}</Badge>}{i.cost !== null && <Badge tone="warn">{t("Tahmini", "Estimate")} {money(i.cost, trip.currency)}</Badge>}</div></div>{s.accepted.includes(n) ? <Badge tone="good"><Check />{t("Eklendi", "Added")}</Badge> : <Button size="sm" variant="outline" busy={busy === n} onClick={() => void accept([n])}><Plus />{t("Ekle", "Add")}</Button>}</li>)}</ul>{open.length > 1 && <Button size="sm" disabled={busy !== null} onClick={() => void accept(open)}><Sparkles />{t(`Kalan ${open.length} öneriyi ekle`, `Add the remaining ${open.length}`)}</Button>}</>}</Panel></article>
  );
}
