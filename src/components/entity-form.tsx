"use client";
import { ImagePlus, Loader2, MapPin, Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { api, explain } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { CURRENCIES } from "@/lib/money";
import { publicUrl, sb } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Field, Input, Select, Textarea } from "./ui/input";
import { Toggle } from "./ui/misc";

type Values = Record<string, unknown>;
interface Base { name: string; label: string; hint?: string; required?: boolean; half?: boolean; show?: (v: Values) => boolean }
export type FieldDef = Base & (
  | { type: "text" | "textarea" | "url" | "email" | "tel" | "date" | "time" | "datetime-local"; placeholder?: string; max?: number }
  | { type: "number"; min?: number; step?: number; unit?: string }
  | { type: "money"; currency?: string }
  | { type: "select"; options: { value: string; label: string }[]; empty?: string }
  | { type: "people"; people: { id: string; name: string }[] }
  | { type: "toggle" }
  | { type: "geo"; near?: { lat: number; lng: number } }
  | { type: "images"; folder: string }
);

const NULL_WHEN_EMPTY = new Set(["url", "tel", "date", "time", "datetime-local", "number", "select"]);

/**
 * Declarative form used for every record in the app. Empty optional values are sent as null (dates, numbers, links)
 * or "" (text). `geo` fills lat/lng (or prefix_lat/prefix_lng) next to its own text value.
 */
export function EntityForm({ fields, initial = {}, onSubmit, submit, validate, children }: {
  fields: (FieldDef | false | null | undefined)[]; initial?: Values; submit: string;
  onSubmit: (v: Values) => Promise<boolean | void>; validate?: (v: Values) => Record<string, string> | null;
  children?: (v: Values, set: (n: string, x: unknown) => void) => React.ReactNode;
}) {
  const { t } = useI18n();
  const defs = fields.filter(Boolean) as FieldDef[];
  const [v, setV] = useState<Values>(() => ({ ...initial }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [extra, noteExtra] = useState<string[]>([]);
  const geoPrefix = (n: string) => (n !== "place" && n.endsWith("_place") ? n.replace("_place", "_") : "");
  const set = (n: string, val: unknown) => { setV((o) => ({ ...o, [n]: val })); setErrors((e) => (e[n] ? { ...e, [n]: "" } : e)); };
  const visible = defs.filter((f) => !f.show || f.show(v));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const err: Record<string, string> = {};
    // only send what this form edits, never the whole row it was opened with
    const keys = new Set(extra);
    for (const f of defs) {
      keys.add(f.name);
      if (f.type === "money") keys.add(f.currency ?? "currency");
      if (f.type === "geo") { keys.add(`${geoPrefix(f.name)}lat`); keys.add(`${geoPrefix(f.name)}lng`); }
    }
    const out: Values = Object.fromEntries([...keys].filter((k) => v[k] !== undefined).map((k) => [k, v[k]]));
    for (const f of visible) {
      const val = v[f.name];
      const empty = val === undefined || val === null || val === "" || (Array.isArray(val) && !val.length);
      if (f.required && empty) err[f.name] = t("Bu alanı doldur.", "Fill in this field.");
      if (f.type === "email" && !empty && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val))) err[f.name] = t("Geçerli bir e-posta adresi yaz.", "Enter a valid email address.");
      if (f.type === "url" && !empty && !/^https?:\/\/\S+\.\S+/i.test(String(val))) err[f.name] = t("https:// ile başlayan tam adresi yaz.", "Enter the full address, starting with https://");
      if ((f.type === "money" || f.type === "number") && !empty && !(Number(val) >= (f.type === "number" ? f.min ?? 0 : 0))) err[f.name] = t("Geçerli bir sayı gir.", "Enter a valid number.");
      if (f.type === "money") out[f.name] = Number(val || 0);
      else if (f.type === "number") out[f.name] = empty ? null : Number(val);
      else if (NULL_WHEN_EMPTY.has(f.type)) out[f.name] = empty ? null : val;
      else if (f.type === "text" || f.type === "email" || f.type === "textarea" || f.type === "geo") out[f.name] = String(val ?? "").trim();
    }
    Object.assign(err, validate?.(out) ?? {});
    if (Object.values(err).some(Boolean)) {
      setErrors(err);
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setBusy(true);
    try { await onSubmit(out); } catch (x) { toast.error(explain((x as Error).message)); } finally { setBusy(false); }
  }

  const setExtra = (n: string, x: unknown) => { if (!extra.includes(n)) noteExtra([...extra, n]); set(n, x); };
  return (
    <form ref={form} onSubmit={save} noValidate className="grid grid-cols-2 gap-x-3 gap-y-4">
      {visible.map((f) => {
        const val = v[f.name];
        const cls = f.half ? "col-span-1" : "col-span-2";
        if (f.type === "toggle") return <div key={f.name} className={cls}><Toggle label={f.label} hint={f.hint} checked={!!val} onChange={(b) => set(f.name, b)} /></div>;
        if (f.type === "people") return <PeoplePicker key={f.name} label={f.label} hint={f.hint} error={errors[f.name]} people={f.people} value={(val as string[]) ?? []} onChange={(x) => set(f.name, x)} />;
        if (f.type === "images") return <Images key={f.name} label={f.label} folder={f.folder} value={(val as string[]) ?? []} onChange={(x) => set(f.name, x)} />;
        return (
          <Field key={f.name} label={f.label} hint={f.hint} error={errors[f.name]} className={cls}>
            {(a) => {
              const p = { ...a, required: f.required, value: String(val ?? "") };
              if (f.type === "textarea") return <Textarea {...p} maxLength={f.max ?? 2000} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />;
              if (f.type === "select") return <Select {...p} onChange={(e) => set(f.name, e.target.value)}>{f.empty !== undefined && <option value="">{f.empty}</option>}{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>;
              if (f.type === "money") {
                const cur = f.currency ?? "currency";
                return <div className="flex"><Input {...p} value={val === 0 ? "" : p.value} placeholder="0" type="number" inputMode="decimal" min={0} step="0.01" className="num rounded-r-none" onChange={(e) => set(f.name, e.target.value)} /><Select aria-label={t("Para birimi", "Currency")} value={String(v[cur] ?? "TRY")} onChange={(e) => set(cur, e.target.value)} className="w-24 rounded-l-none border-l-0 bg-raised">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select></div>;
              }
              if (f.type === "number") return <Input {...p} type="number" inputMode="decimal" min={f.min ?? 0} step={f.step ?? 1} className="num" onChange={(e) => set(f.name, e.target.value)} />;
              if (f.type === "geo") return <GeoInput {...p} near={f.near} onText={(x) => { const pre = geoPrefix(f.name); setV((o) => ({ ...o, [`${pre}lat`]: null, [`${pre}lng`]: null })); set(f.name, x); }} onPick={(r) => { const pre = geoPrefix(f.name); set(f.name, r.label); set(`${pre}lat`, r.lat); set(`${pre}lng`, r.lng); }} />;
              return <Input {...p} type={f.type} maxLength={f.max ?? 300} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />;
            }}
          </Field>
        );
      })}
      {children && <div className="col-span-2">{children(v, setExtra)}</div>}
      <div className="col-span-2 pt-2 in-[[role=dialog]]:sticky in-[[role=dialog]]:-bottom-5 in-[[role=dialog]]:z-10 in-[[role=dialog]]:-mx-5 in-[[role=dialog]]:-mb-5 in-[[role=dialog]]:bg-surface in-[[role=dialog]]:px-5 in-[[role=dialog]]:pb-5 in-[[role=dialog]]:pt-3"><Button type="submit" busy={busy} className="w-full">{submit}</Button></div>
    </form>
  );
}

export function PeoplePicker({ label, hint, error, people, value, onChange }: { label: string; hint?: string; error?: string; people: { id: string; name: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useI18n();
  const all = people.length > 0 && people.every((p) => value.includes(p.id));
  return (
    <fieldset className="col-span-2">
      <legend className="mb-1.5 flex w-full items-center justify-between text-sm font-medium">{label}<button type="button" className="text-[13px] text-primary" onClick={() => onChange(all ? [] : people.map((p) => p.id))}>{all ? t("Temizle", "Clear") : t("Herkesi seç", "Select everyone")}</button></legend>
      <div className="flex flex-wrap gap-2">
        {people.map((p) => {
          const on = value.includes(p.id);
          return <button key={p.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])} className={cn("h-9 rounded-full border px-3 text-sm transition-colors", on ? "border-primary bg-primary text-primary-fg" : "bg-surface hover:bg-raised")}>{p.name}</button>;
        })}
      </div>
      {(error || hint) && <p className={cn("mt-1.5 text-[13px]", error ? "text-bad" : "text-muted")}>{error || hint}</p>}
    </fieldset>
  );
}

export interface GeoHit { label: string; detail: string; lat: number; lng: number; km?: number | null }
function GeoInput({ onText, onPick, near, value, ...p }: { id: string; value: string; near?: { lat: number; lng: number }; onText: (s: string) => void; onPick: (r: GeoHit) => void } & Omit<React.ComponentProps<"input">, "value">) {
  const { t, l } = useI18n();
  const [hits, setHits] = useState<GeoHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  async function search() {
    if (value.trim().length < 3) return;
    setBusy(true);
    try { setHits((await api<{ hits: GeoHit[] }>(`/api/geo?q=${encodeURIComponent(value)}&l=${l}${near ? `&lat=${near.lat}&lng=${near.lng}` : ""}`)).hits); }
    catch (e) { toast.error(explain((e as Error).message)); } finally { setBusy(false); }
  }
  return (
    <div className="relative">
      <Input {...p} value={value} className="pr-12" onChange={(e) => { onText(e.target.value); setHits(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} />
      <button type="button" onClick={search} aria-label={t("Haritada ara", "Find on the map")} className="absolute right-1 top-1 grid size-9 place-items-center rounded-lg text-primary hover:bg-raised">{busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}</button>
      {hits && (
        <ul className="absolute inset-x-0 top-12 z-20 max-h-56 overflow-y-auto rounded-xl border bg-surface p-1 shadow-xl">
          {hits.map((h, i) => <li key={i}><button type="button" onClick={() => { onPick(h); setHits(null); }} className="flex w-full gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-raised"><MapPin className="mt-0.5 size-4 shrink-0 text-accent" /><span><span className="block font-medium">{h.label}</span><span className="line-clamp-2 block text-[13px] text-muted">{h.detail}</span>{h.km != null && <span className={cn("block text-[12px] font-semibold", h.km > 150 ? "text-warn" : "text-muted")}>{t(`Tatil şehrine ${h.km.toLocaleString(l)} km`, `${h.km.toLocaleString(l)} km from the trip city`)}</span>}</span></button></li>)}
          {!hits.length && <li className="px-3 py-2.5 text-sm text-muted">{t("Sonuç yok. Metni olduğu gibi kaydedebilirsin.", "No results. You can still save the text as it is.")}</li>}
        </ul>
      )}
    </div>
  );
}

export async function uploadCover(folder: string, file: File) {
  const path = `${folder}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
  const { error } = await sb().storage.from("covers").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return publicUrl("covers", path);
}
function Images({ label, folder, value, onChange }: { label: string; folder: string; value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const ok: string[] = [];
    for (const f of files) try { ok.push(await uploadCover(folder, f)); } catch (e) { toast.error(explain((e as Error).message)); }
    onChange([...value, ...ok]);
    setBusy(false);
  }
  return (
    <div className="col-span-2">
      <p className="mb-1.5 text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-2">
        {value.map((u) => (
          <div key={u} className="relative">
            <img src={u} alt="" className="h-20 w-28 rounded-lg object-cover" />
            <button type="button" aria-label={t("Fotoğrafı kaldır", "Remove photo")} onClick={() => onChange(value.filter((x) => x !== u))} className="absolute -right-1.5 -top-1.5 grid size-7 place-items-center rounded-full bg-ink text-bg"><X className="size-3.5" /></button>
          </div>
        ))}
        <label className="grid h-20 w-28 cursor-pointer place-items-center rounded-lg border border-dashed text-muted hover:bg-raised focus-within:outline-2 focus-within:outline-ring">
          {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" aria-label={t("Fotoğraf yükle", "Upload photos")} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
        </label>
      </div>
      <div className="mt-2 flex gap-2">
        <Input type="url" aria-label={t("Fotoğraf bağlantısı", "Photo link")} placeholder={t("ya da fotoğraf bağlantısı yapıştır", "or paste a photo link")} value={url} onChange={(e) => setUrl(e.target.value)} />
        <Button variant="outline" disabled={!/^https:\/\/\S+$/.test(url)} onClick={() => { onChange([...value, url]); setUrl(""); }}>{t("Ekle", "Add")}</Button>
      </div>
    </div>
  );
}
