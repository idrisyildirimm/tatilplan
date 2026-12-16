"use client";
import { ImagePlus, MapPin, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CitySearch, type City } from "@/components/city-search";
import { Cover, CoverPicker } from "@/components/cover";
import { PeoplePicker } from "@/components/entity-form";
import { flushNotifications } from "@/components/group/talk";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Empty, Loading } from "@/components/ui/misc";
import { explain, invalidate } from "@/lib/data";
import { nights } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useGroup, useGroups, useMe } from "@/lib/me";
import { CURRENCIES } from "@/lib/money";
import { sb } from "@/lib/supabase/client";

export default function NewTrip() {
  const { t, money } = useI18n(), { profile } = useMe(), router = useRouter(), groups = useGroups();
  const [f, setF] = useState({ name: "", description: "", start: "", end: "", budget: "", currency: "", group: "" }), [cities, setCities] = useState<City[]>([]), [cover, setCover] = useState<{ url: string; credit: string | null } | null>(null), [off, setOff] = useState<string[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState<Record<string, string>>({});
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the query string is only known in the browser
  useEffect(() => { const q = new URLSearchParams(location.search); setF((o) => ({ ...o, group: q.get("group") ?? "", start: q.get("start") ?? "", end: q.get("end") ?? "" })); }, []);
  const gid = f.group || groups.rows[0]?.id, g = useGroup(gid), cur = f.currency || profile?.default_currency || "TRY", people = g.travelers.filter((x) => !off.includes(x.id)).map((x) => x.id);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF((o) => ({ ...o, [k]: e.target.value })); setErr({}); };
  const n = f.start && f.end && f.end >= f.start ? nights(f.start, f.end) : null;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const x: Record<string, string> = {}, need = t("Bu alanı doldur.", "Fill in this field.");
    if (!f.name.trim()) x.name = need; if (!f.start) x.start = need; if (!f.end) x.end = need; else if (f.end < f.start) x.end = t("Dönüş, gidişten önce olamaz.", "The end cannot be before the start.");
    else if (nights(f.start, f.end) > 365) x.end = t("Bir tatil en fazla 365 gün sürebilir.", "A trip can last up to 365 days.");
    setErr(x); if (Object.keys(x).length) return;
    setBusy(true);
    const { data, error } = await sb().rpc("create_trip", { p: { group_id: gid, name: f.name.trim(), description: f.description.trim(), cover_url: cover?.url ?? null, cover_credit: cover?.credit ?? null, start_date: f.start, end_date: f.end, timezone: cities.find((c) => c.timezone)?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone, budget: Number(f.budget) || 0, currency: cur, destinations: cities, travelers: people } });
    if (error) { toast.error(explain(error.message)); setBusy(false); return; }
    await invalidate("trips"); flushNotifications(); router.push(`/app/trips/${data}`);
  }
  if (groups.loading) return <Loading />;
  if (!groups.rows.length) return <Empty icon={Users} title={t("Önce bir grup kur", "Create a group first")} body={t("Tatiller bir gruba aittir. Tek kişilik bir grup da olur.", "Trips belong to a group. A group of one is fine too.")}><Button asChild><Link href="/app/groups?new=1">{t("Grup kur", "Create a group")}</Link></Button></Empty>;
  return (
    <form onSubmit={save} noValidate className="mx-auto grid max-w-3xl gap-6">
      <h1>{t("Yeni tatil", "New trip")}</h1>
      <Cover src={cover?.url} className="flex h-56 items-end justify-between gap-3 rounded-photo p-5 text-white sm:h-72"><div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#0b1629]/75 to-transparent" /><div className="min-w-0"><p className="truncate font-display text-3xl font-bold">{f.name || t("Tatilinin adı", "Your trip's name")}</p>{cover?.credit && <p className="truncate text-[12px] opacity-80">{cover.credit}</p>}</div>
        <CoverPicker query={cities[0]?.city ?? ""} folder={gid} onPick={(url, credit) => setCover({ url, credit })} trigger={<Button variant="glass"><ImagePlus />{t("Fotoğraf seç", "Choose photo")}</Button>} /></Cover>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Tatil adı", "Trip name")} error={err.name} className="sm:col-span-2">{(a) => <Input {...a} value={f.name} onChange={set("name")} maxLength={120} placeholder={t("Kapadokya hafta sonu", "Cappadocia weekend")} />}</Field>
        <div className="sm:col-span-2"><p className="mb-1.5 text-sm font-medium">{t("Gidilecek yerler", "Destinations")}</p><CitySearch label={t("Şehir ara", "Search a city")} onPick={(c) => setCities((o) => [...o, c])} />
          {cities.length > 0 && <ol className="mt-2 flex flex-wrap gap-2">{cities.map((c, i) => <li key={i} className="flex items-center gap-1.5 rounded-full border bg-surface py-1 pl-3 pr-1 text-sm"><MapPin className="size-3.5 text-accent" />{[c.city, c.country].filter(Boolean).join(", ")}<button type="button" aria-label={t(`${c.city} kaldır`, `Remove ${c.city}`)} onClick={() => setCities(cities.filter((_, k) => k !== i))} className="grid size-7 place-items-center rounded-full hover:bg-raised"><X className="size-3.5" /></button></li>)}</ol>}
          <p className="mt-1.5 text-[13px] text-muted">{t("Kararsızsanız boş bırakın, alternatifleri tatil içinde karşılaştırın.", "Undecided? Leave this empty and compare alternatives inside the trip.")}</p></div>
        <Field label={t("Gidiş", "Start")} error={err.start}>{(a) => <Input {...a} type="date" value={f.start} onChange={set("start")} />}</Field>
        <Field label={t("Dönüş", "End")} error={err.end} hint={n !== null ? t(`${n + 1} gün, ${n} gece`, `${n + 1} days, ${n} nights`) : undefined}>{(a) => <Input {...a} type="date" min={f.start} value={f.end} onChange={set("end")} />}</Field>
        <Field label={t("Tahmini toplam bütçe", "Estimated total budget")} hint={Number(f.budget) > 0 && people.length ? t(`Kişi başı ${money(Number(f.budget) / people.length, cur)}`, `${money(Number(f.budget) / people.length, cur)} per person`) : undefined}>{(a) => <div className="flex"><Input {...a} type="number" min={0} inputMode="decimal" className="num rounded-r-none" value={f.budget} onChange={set("budget")} placeholder="0" /><Select aria-label={t("Para birimi", "Currency")} className="w-24 rounded-l-none border-l-0 bg-raised" value={cur} onChange={set("currency")}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></div>}</Field>
        {groups.rows.length > 1 ? <Field label={t("Grup", "Group")}>{(a) => <Select {...a} value={gid} onChange={(e) => { set("group")(e); setOff([]); }}>{groups.rows.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field> : <div />}
        <div className="sm:col-span-2"><PeoplePicker label={t("Kimler geliyor?", "Who is coming?")} people={g.travelers} value={people} onChange={(v) => setOff(g.travelers.filter((x) => !v.includes(x.id)).map((x) => x.id))} /></div>
        <Field label={t("Açıklama", "Description")} className="sm:col-span-2">{(a) => <Textarea {...a} value={f.description} onChange={set("description")} maxLength={2000} />}</Field>
      </div>
      <Button type="submit" size="lg" busy={busy}>{t("Tatili oluştur", "Create trip")}</Button>
    </form>
  );
}
