"use client";
import { Download, ExternalLink, FileText, FolderLock, Lock, Pencil, Trash2, Upload, Users, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { act, explain } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { DOC_KINDS, options } from "@/lib/labels";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { useDocs, useHotels, useTransports } from "@/lib/trip-data";
import type { Doc, DocKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EntityForm, type FieldDef } from "../entity-form";
import { Button } from "../ui/button";
import { Modal, useConfirm } from "../ui/dialog";
import { Badge, Empty, Loading, Menu, Panel, SectionHead, Segmented } from "../ui/misc";

export const DOC_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp", MAX = 20 * 1024 * 1024, CACHE = "tc-private-docs";
type Link = { hotel_id?: string; transport_id?: string; expense_id?: string; settlement_id?: string };
/** Row first (its policies decide who may read), then the file. A failed upload leaves nothing behind. */
export async function uploadDoc(o: { file: File; title: string; kind: DocKind; visibility: Doc["visibility"]; group_id: string; trip_id: string | null; link?: Link; allow_offline?: boolean; expires_on?: string | null; share?: string[] }) {
  if (!DOC_ACCEPT.split(",").includes(o.file.type)) return { error: { message: "mime type" } };
  if (o.file.size > MAX) return { error: { message: "exceeded the maximum" } };
  const id = crypto.randomUUID(), ext = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[o.file.type], path = `${o.group_id}/${id}/file.${ext}`;
  const { error } = await sb().from("documents").insert({ id, group_id: o.group_id, trip_id: o.trip_id, title: o.title.slice(0, 200), kind: o.kind, path, mime: o.file.type, size: o.file.size, visibility: o.visibility, allow_offline: o.allow_offline ?? false, expires_on: o.expires_on ?? null, ...o.link });
  if (error) return { error };
  const up = await sb().storage.from("documents").upload(path, o.file, { contentType: o.file.type });
  if (up.error) { await sb().from("documents").delete().eq("id", id); return { error: up.error }; }
  if (o.visibility === "selected" && o.share?.length) return sb().from("document_shares").insert(o.share.map((user_id) => ({ document_id: id, user_id })));
  return { error: null };
}
const key = (id: string) => `/offline-document/${id}`;
async function fetchDoc(d: Doc) {
  const hit = "caches" in window ? await (await caches.open(CACHE)).match(key(d.id)) : undefined;
  if (hit) return hit.blob();
  const { data, error } = await sb().storage.from("documents").download(d.path);
  if (error) throw new Error(error.message || "Failed to fetch");
  return data;
}
/** Keeps documents marked "available offline" on this device and removes the ones that no longer are. */
export function useOfflineDocs() {
  const { rows, loading, error } = useDocs();
  useEffect(() => {
    if (loading || error || !navigator.onLine || !("caches" in window)) return;
    void (async () => {
      const c = await caches.open(CACHE), keep = new Set(rows.filter((d) => d.allow_offline).map((d) => key(d.id)));
      for (const k of rows.filter((d) => !d.allow_offline)) await c.delete(key(k.id));
      for (const d of rows) if (keep.has(key(d.id)) && !(await c.match(key(d.id)))) { const { data } = await sb().storage.from("documents").download(d.path); if (data) await c.put(key(d.id), new Response(data, { headers: { "Content-Type": d.mime } })); }
    })().catch(() => {});
  }, [rows, loading, error]);
}
export function Viewer({ d, onClose }: { d: Doc | null; onClose: () => void }) {
  const { t } = useI18n(), [url, setUrl] = useState<string | null>(null);
  useEffect(() => { if (!d) return; let u: string | null = null, live = true; fetchDoc(d).then((b) => { if (live) setUrl(u = URL.createObjectURL(new Blob([b], { type: d.mime }))); }, (e) => { toast.error(explain(e.message)); onClose(); }); return () => { live = false; setUrl(null); if (u) URL.revokeObjectURL(u); }; }, [d?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal wide open={!!d} onOpenChange={(o) => !o && onClose()} title={d?.title ?? ""}>{d && (!url ? <Loading /> : <>
      {d.mime === "application/pdf" ? <iframe src={url} title={d.title} className="h-[60dvh] w-full rounded-xl border bg-white" /> : <img src={url} alt={d.title} className="mx-auto max-h-[65dvh] rounded-xl object-contain" />}
      <div className="mt-3 flex flex-wrap gap-2"><Button asChild variant="outline"><a href={url} target="_blank" rel="noreferrer"><ExternalLink />{t("Yeni sekmede aç", "Open in a new tab")}</a></Button><Button asChild variant="outline"><a href={url} download={`${d.title}.${d.path.split(".").pop()}`}><Download />{t("İndir", "Download")}</a></Button></div></>)}</Modal>
  );
}
export function DocChip({ d }: { d: Doc }) {
  const [open, setOpen] = useState(false), K = DOC_KINDS[d.kind];
  return <><button onClick={() => setOpen(true)} className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm font-medium hover:bg-raised"><K.icon className="size-4 shrink-0 text-primary" /><span className="truncate">{d.title}</span>{d.visibility === "private" && <Lock className="size-3 text-muted" />}</button><Viewer d={open ? d : null} onClose={() => setOpen(false)} /></>;
}
export function LinkedDocs({ link, kind, title }: { link: Link; kind: DocKind; title: string }) {
  const { t } = useI18n(), docs = useDocs().rows.filter((d) => (link.hotel_id ? d.hotel_id === link.hotel_id : d.transport_id === link.transport_id)), [add, setAdd] = useState(false);
  return <div className="mt-4 flex flex-wrap gap-2">{docs.map((d) => <DocChip key={d.id} d={d} />)}<button onClick={() => setAdd(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed px-3 text-sm text-muted hover:bg-raised"><Upload className="size-4" />{t("Belge ekle", "Add document")}</button><UploadDialog open={add} onOpenChange={setAdd} initial={{ kind, title, ...link }} /></div>;
}
export function UploadDialog({ open, onOpenChange, initial, edit }: { open: boolean; onOpenChange: (o: boolean) => void; initial?: Partial<Doc>; edit?: Doc }) {
  const { trip, members, userName } = useTrip(), { uid } = useMe(), { t, l } = useI18n(), [file, setFile] = useState<File | null>(null), hotels = useHotels().rows, trans = useTransports().rows, others = members.filter((m) => m.user_id !== uid), shared = edit?.document_shares?.map((s) => s.user_id) ?? [];
  const close = (o: boolean) => { onOpenChange(o); if (!o) setFile(null); };
  const fields: (FieldDef | false)[] = [{ name: "title", label: t("Belge adı", "Document name"), type: "text", required: true, max: 200 }, { name: "kind", label: t("Tür", "Type"), type: "select", options: options(DOC_KINDS, l), half: true }, { name: "expires_on", label: t("Geçerlilik tarihi", "Expires"), type: "date", half: true }, { name: "visibility", label: t("Kimler görebilir?", "Who can see it?"), type: "select", options: [{ value: "private", label: t("Yalnızca ben", "Only me") }, { value: "selected", label: t("Seçtiğim kişiler", "People I choose") }, { value: "group", label: t("Bütün grup", "The whole group") }] }, { name: "share", label: t("Paylaşılacak kişiler", "Share with"), type: "people", people: others.map((m) => ({ id: m.user_id, name: userName(m.user_id) })), show: (v) => v.visibility === "selected" }, { name: "allow_offline", label: t("Çevrimdışı kullanılabilsin", "Available offline"), hint: t("Belgeyi görebilen kişilerin cihazında da saklanır.", "Also kept on the devices of people who can see it."), type: "toggle" }, hotels.length > 0 && { name: "hotel_id", label: t("Otel", "Hotel"), type: "select", empty: t("Bağlama", "None"), options: hotels.map((h) => ({ value: h.id, label: h.name })), half: true }, trans.length > 0 && { name: "transport_id", label: t("Yolculuk", "Journey"), type: "select", empty: t("Bağlama", "None"), options: trans.map((x) => ({ value: x.id, label: `${x.from_place} – ${x.to_place}` })), half: true }];
  async function save(v: Record<string, unknown>) {
    const share = (v.share as string[]) ?? [];
    if (edit) {
      const { share: _s, ...b } = v;
      if (!(await act(sb().from("documents").update(b).eq("id", edit.id)))) return;
      const want = v.visibility === "selected" ? share : [], gone = shared.filter((x) => !want.includes(x)), fresh = want.filter((x) => !shared.includes(x));
      if (gone.length) await act(sb().from("document_shares").delete().eq("document_id", edit.id).in("user_id", gone));
      if (fresh.length) await act(sb().from("document_shares").insert(fresh.map((user_id) => ({ document_id: edit.id, user_id }))));
      await act(Promise.resolve({ error: null }), ["documents"], t("Kaydedildi", "Saved")); close(false); return;
    }
    if (!file) { toast.error(t("Önce bir dosya seç.", "Choose a file first.")); return; }
    if (await act(uploadDoc({ file, title: v.title as string, kind: v.kind as DocKind, visibility: v.visibility as Doc["visibility"], allow_offline: !!v.allow_offline, expires_on: v.expires_on as string | null, share, group_id: trip.group_id, trip_id: trip.id, link: { hotel_id: (v.hotel_id as string) || undefined, transport_id: (v.transport_id as string) || undefined } }), ["documents"], t("Belge yüklendi", "Document uploaded"))) close(false);
  }
  return (
    <Modal open={open} onOpenChange={close} title={edit ? t("Belgeyi düzenle", "Edit document") : t("Belge yükle", "Upload a document")}>
      {!edit && <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); setFile(e.dataTransfer.files[0] ?? null); }} className="mb-4 grid cursor-pointer justify-items-center gap-1 rounded-panel border-2 border-dashed p-6 text-center hover:bg-raised focus-within:border-primary"><Upload className="size-6 text-primary" /><b className="break-all">{file?.name ?? t("Dosya seç ya da buraya bırak", "Choose a file or drop it here")}</b><span className="text-[13px] text-muted">{t("PDF, JPG, PNG ya da WebP, en fazla 20 MB", "PDF, JPG, PNG or WebP, up to 20 MB")}</span><input type="file" accept={DOC_ACCEPT} className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>}
      <EntityForm key={edit?.id ?? "new"} initial={edit ? { ...edit, share: shared } : { kind: "other", visibility: "private", share: [], ...initial }} submit={edit ? t("Kaydet", "Save") : t("Yükle", "Upload")} fields={fields} onSubmit={save} />
    </Modal>
  );
}
export function Documents() {
  const { trip, userName } = useTrip(), { uid } = useMe(), { t, l } = useI18n(), { rows, loading } = useDocs(), [add, setAdd] = useState(false), [edit, setEdit] = useState<Doc | null>(null), [view, setView] = useState<Doc | null>(null), [f, setF] = useState<"all" | "mine" | "shared">("all"), confirm = useConfirm();
  const list = rows.filter((d) => f === "all" || (f === "mine") === (d.owner_id === uid));
  const remove = async (d: Doc) => { if (!(await confirm({ title: t(`${d.title} silinsin mi?`, `Delete ${d.title}?`), action: t("Sil", "Delete") }))) return; if (await act(sb().storage.from("documents").remove([d.path]))) { if ("caches" in window) await (await caches.open(CACHE)).delete(key(d.id)); await act(sb().from("documents").delete().eq("id", d.id), ["documents"], t("Silindi", "Deleted")); } };
  return (
    <>
      <SectionHead title={t("Belgeler", "Documents")}><Segmented label={t("Filtre", "Filter")} value={f} onChange={setF} items={[{ value: "all", label: t("Hepsi", "All") }, { value: "mine", label: t("Benim", "Mine") }, { value: "shared", label: t("Benimle paylaşılan", "Shared with me") }]} /><Button onClick={() => setAdd(true)}><Upload />{t("Belge yükle", "Upload")}</Button></SectionHead>
      <p className="mb-4 flex items-center gap-2 text-sm text-muted"><FolderLock className="size-4 shrink-0" />{t("Yüklediğin belgeyi sen paylaşmadıkça yöneticiler dahil kimse göremez.", "Nobody, admins included, sees your document until you share it.")}</p>
      {loading ? <Loading /> : !list.length ? <Empty icon={FileText} title={t("Burada belge yok", "No documents here")} body={t("Bilet, rezervasyon, pasaport, vize ya da sigorta belgelerini ekle.", "Add tickets, bookings, passports, visas or insurance.")} /> : <ul className="grid gap-3 md:grid-cols-2">{list.map((d) => { const K = DOC_KINDS[d.kind], soon = d.expires_on && d.expires_on < trip.end_date; return <li key={d.id}><Panel className="flex h-full items-start gap-3"><button onClick={() => setView(d)} className="flex min-w-0 flex-1 items-start gap-3 text-left"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-raised text-primary"><K.icon className="size-5" /></span><span className="min-w-0"><b className="block truncate">{d.title}</b><span className="block text-[13px] text-muted">{K[l]}, {(d.size / 1048576).toLocaleString(l, { maximumFractionDigits: 1 })} MB{d.owner_id !== uid && `, ${userName(d.owner_id)}`}</span>{d.expires_on && <span className={cn("block text-[13px]", soon ? "font-semibold text-bad" : "text-muted")}>{t(`Geçerlilik: ${fmt(d.expires_on, "d MMM yyyy", l)}`, `Valid until ${fmt(d.expires_on, "d MMM yyyy", l)}`)}{soon && t(" (tatil bitmeden doluyor)", " (expires before the trip ends)")}</span>}<span className="mt-1.5 flex flex-wrap gap-1.5"><Badge tone={d.visibility === "private" ? "plain" : "primary"}>{d.visibility === "private" ? <><Lock />{t("Yalnızca ben", "Only me")}</> : d.visibility === "group" ? <><Users />{t("Bütün grup", "Whole group")}</> : <><Users />{d.owner_id === uid ? t(`${d.document_shares?.length ?? 0} kişi`, `${d.document_shares?.length ?? 0} people`) : t("Seninle paylaşıldı", "Shared with you")}</>}</Badge>{d.allow_offline && <Badge><WifiOff />{t("Çevrimdışı", "Offline")}</Badge>}</span></span></button>{d.owner_id === uid && <Menu label={t(`${d.title} için işlemler`, `Actions for ${d.title}`)} actions={[{ label: t("Düzenle ve paylaş", "Edit and share"), icon: Pencil, onSelect: () => setEdit(d) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: () => void remove(d) }]} />}</Panel></li>; })}</ul>}
      <UploadDialog open={add} onOpenChange={setAdd} />{edit && <UploadDialog open edit={edit} onOpenChange={(o) => !o && setEdit(null)} />}<Viewer d={view} onClose={() => setView(null)} />
    </>
  );
}
