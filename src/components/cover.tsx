"use client";
import { Camera, ImageIcon, Loader2, Upload } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { api, explain } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/supabase/shared";
import { cn } from "@/lib/utils";
import { uploadCover } from "./entity-form";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";
import { Input } from "./ui/input";

/** Trip photo. Without one, a quiet shutter pattern in the brand colour. */
export function Cover({ src, className, children, alt = "" }: { src?: string | null; className?: string; children?: React.ReactNode; alt?: string }) {
  const [bad, setBad] = useState<string | null>(null);
  return (
    <div className={cn("relative isolate overflow-hidden bg-[#1d4e9e]", className)}>
      {src && bad !== src
        ? <img src={media(src)} alt={alt} onError={() => setBad(src)} className="absolute inset-0 -z-10 size-full object-cover" />
        : <div aria-hidden className="absolute inset-0 -z-10 bg-[repeating-linear-gradient(180deg,#1d4e9e_0_14px,#2a63bd_14px_17px)]" />}
      {children}
    </div>
  );
}
/** A passport stamp pressed onto a trip photo: the city round the rim, a short line in the middle. */
export function Stamp({ ring, top, big, className }: { ring: string; top: string; big: string; className?: string }) {
  const id = useId();
  const text = `${ring.toLocaleUpperCase("tr")} • TATİLPLANLA • `.repeat(3).slice(0, 64);
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={cn("stamp size-24 text-white sm:size-28", className)}>
      <defs><path id={id} d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1-92 0" /></defs>
      <circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" strokeWidth="2.5" opacity=".9" />
      <circle cx="60" cy="60" r="36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" opacity=".75" />
      <text fontSize="9.5" fontWeight="700" letterSpacing="1.6" fill="currentColor" opacity=".92"><textPath href={`#${id}`} textLength="286">{text}</textPath></text>
      <text x="60" y="52" textAnchor="middle" fontSize="9" fontWeight="700" letterSpacing="1.2" fill="currentColor" opacity=".85">{top.toLocaleUpperCase("tr")}</text>
      <text x="60" y="76" textAnchor="middle" fontSize="24" fontWeight="800" fill="currentColor" style={{ fontFamily: "var(--font-disp)" }}>{big}</text>
    </svg>
  );
}
interface Photo { url: string; page: string; title: string; credit: string }
/** Pick a freely licensed Wikimedia Commons photo (credited) or upload one. */
export function CoverPicker({ query, folder, onPick, trigger }: { query: string; folder: string; onPick: (url: string, credit: string | null) => void; trigger: React.ReactElement<{ onClick?: () => void }> }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false), [q, setQ] = useState(query), [busy, setBusy] = useState(false), [photos, setPhotos] = useState<Photo[] | null>(null);
  async function search(term: string) {
    if (term.trim().length < 2) return;
    setBusy(true);
    try { setPhotos((await api<{ photos: Photo[] }>(`/api/photos?q=${encodeURIComponent(term)}`)).photos); } catch (e) { toast.error(explain((e as Error).message)); }
    setBusy(false);
  }
  async function upload(f?: File) {
    if (!f) return;
    setBusy(true);
    try { onPick(await uploadCover(folder, f), null); setOpen(false); } catch (e) { toast.error(explain((e as Error).message)); }
    setBusy(false);
  }
  return (
    <>
      <span onClick={() => { setOpen(true); setQ(query); if (query) void search(query); }}>{trigger}</span>
      <Modal wide open={open} onOpenChange={setOpen} title={t("Kapak fotoğrafı", "Cover photo")} description={t("Wikimedia Commons'taki özgür lisanslı fotoğraflar ya da kendi fotoğrafın", "Freely licensed photos from Wikimedia Commons, or your own")}>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void search(q); }}>
          <Input aria-label={t("Fotoğraf ara", "Search photos")} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Şehir ya da yer adı", "City or place")} /><Button type="submit" busy={busy}>{t("Ara", "Search")}</Button>
          <label className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-control border px-3 text-sm font-semibold hover:bg-raised"><Upload className="size-4" /><span className="max-sm:sr-only">{t("Yükle", "Upload")}</span><input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} /></label>
        </form>
        <div className="mt-4 grid min-h-40 grid-cols-2 gap-2 sm:grid-cols-3">
          {photos?.map((p) => <button key={p.url} type="button" onClick={() => { onPick(p.url, p.credit); setOpen(false); }} className="group overflow-hidden rounded-xl text-left">
            <img src={p.url} alt={p.title} loading="lazy" className="aspect-[3/2] w-full bg-raised object-cover" /></button>)}
          {busy && !photos && <div className="col-span-full grid place-items-center"><Loader2 className="animate-spin text-primary" /></div>}
          {photos?.length === 0 && <p className="col-span-full flex items-center gap-2 text-sm text-muted"><ImageIcon className="size-4" />{t("Fotoğraf bulunamadı. Başka bir yer adı dene.", "No photos found. Try another place name.")}</p>}
        </div>
      </Modal>
    </>
  );
}

/** The photographer and licence stay available (CC BY-SA asks for it) but out of sight: a small camera button shows them on tap. */
export function PhotoCredit({ text, className, overlay }: { text: string; className?: string; overlay?: boolean }) {
  const { t } = useI18n(), [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(!open); }} aria-expanded={open} aria-label={t("Fotoğraf bilgisi", "Photo credit")}
        className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full text-[11px] transition", overlay ? "bg-black/45 px-2 py-1 text-white backdrop-blur" : "px-1.5 py-1 text-muted hover:text-ink")}>
        <Camera className="size-3.5 shrink-0" />{open && <span className="truncate">{text}</span>}
      </button>
    </div>
  );
}
