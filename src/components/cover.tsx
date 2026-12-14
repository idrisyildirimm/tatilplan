"use client";
import { ImageIcon, Loader2, Upload } from "lucide-react";
import { useState } from "react";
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
            <img src={p.url} alt={p.title} loading="lazy" className="aspect-[3/2] w-full bg-raised object-cover" /><span className="block truncate pt-1 text-[12px] text-muted">{p.credit}</span></button>)}
          {busy && !photos && <div className="col-span-full grid place-items-center"><Loader2 className="animate-spin text-primary" /></div>}
          {photos?.length === 0 && <p className="col-span-full flex items-center gap-2 text-sm text-muted"><ImageIcon className="size-4" />{t("Fotoğraf bulunamadı. Başka bir yer adı dene.", "No photos found. Try another place name.")}</p>}
        </div>
      </Modal>
    </>
  );
}
