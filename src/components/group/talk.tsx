"use client";
import { CornerDownRight, Link2, Megaphone, MessageCircle, Pencil, Pin, Send, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EntityForm } from "@/components/entity-form";
import { Button } from "@/components/ui/button";
import { Modal, useConfirm } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Avatar, Badge, Empty, Menu, Panel, SectionHead } from "@/components/ui/misc";
import { act, api, useTable } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useMe, type GroupInfo } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import type { Announcement, Message } from "@/lib/types";
import { cn } from "@/lib/utils";

export const flushNotifications = () => void api("/api/notify", {}).catch(() => {});

export type Ref = { kind: NonNullable<Message["ref_kind"]>; id: string; label: string };
/** Group chat, or a trip's own chat when tripId is given. A trip message can answer a plan, an expense, a hotel or a place. */
export function Chat({ g, tripId, refs, linkTo, start }: { g: GroupInfo; tripId?: string; refs?: Ref[]; linkTo?: (r: Ref) => string; start?: Ref | null }) {
  const { t, l } = useI18n(), { uid } = useMe(), gid = g.group!.id, [body, setBody] = useState(""), [busy, setBusy] = useState(false), end = useRef<HTMLDivElement>(null), confirm = useConfirm(), [ref, setRef] = useState<Ref | null>(start ?? null), [pick, setPick] = useState(false), [q, setQ] = useState("");
  const { rows } = useTable<Message>("messages", tripId ? { trip_id: tripId } : { group_id: gid, trip_id: null }, { order: "created_at", desc: true, limit: 200 });
  const list = [...rows].reverse(), last = rows[0]?.id;
  useEffect(() => { end.current?.parentElement?.scrollTo({ top: 1e9 }); }, [last]);
  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    if (await act(sb().from("messages").insert({ group_id: gid, trip_id: tripId ?? null, body: body.trim(), ref_kind: ref?.kind ?? null, ref_id: ref?.id ?? null, ref_label: ref?.label.slice(0, 200) ?? null }), ["messages"])) { setBody(""); setRef(null); flushNotifications(); }
    setBusy(false);
  }
  return (
    <Panel className="flex h-[min(70dvh,44rem)] flex-col p-0 sm:p-0">
      <div className="flex-1 overflow-y-auto p-4" role="log" aria-label={t("Grup sohbeti", "Group chat")}>
        {!list.length && <Empty icon={MessageCircle} title={t("İlk mesajı sen yaz", "Write the first message")} />}
        {list.map((m, i) => {
          const mine = m.user_id === uid, prev = list[i - 1], day = m.created_at.slice(0, 10) !== prev?.created_at.slice(0, 10), first = day || prev?.user_id !== m.user_id;
          return (
            <div key={m.id}>
              {day && <p className="my-3 text-center text-[13px] text-muted">{fmt(m.created_at, "d MMMM EEEE", l)}</p>}
              <div className={cn("group flex items-end gap-2", first ? "mt-3" : "mt-0.5", mine && "flex-row-reverse")}>
                {!mine && <span className="w-8">{first && <Avatar name={g.userName(m.user_id)} src={g.avatar(m.user_id)} className="size-8 text-[11px]" />}</span>}
                <div className={cn("max-w-[78%] rounded-2xl px-3.5 py-2", mine ? "bg-primary text-primary-fg" : "bg-raised")}>
                  {!mine && first && <p className="text-[13px] font-semibold">{g.userName(m.user_id)}</p>}
                  {m.ref_kind && m.ref_label && (() => { const r = { kind: m.ref_kind, id: m.ref_id!, label: m.ref_label }, inner = <><CornerDownRight className="size-3.5 shrink-0" /><span className="truncate"><span className="opacity-75">{KIND[r.kind][l]}: </span>{r.label}</span></>, cls = cn("mb-1 flex max-w-full items-center gap-1.5 rounded-lg border-l-2 px-2 py-1 text-[13px]", mine ? "border-primary-fg/60 bg-primary-fg/15" : "border-primary bg-surface"); return linkTo ? <Link href={linkTo(r)} className={cls}>{inner}</Link> : <p className={cls}>{inner}</p>; })()}
                  <p className="whitespace-pre-wrap break-words">{m.body}</p><p className="text-right text-[11px] opacity-75">{fmt(m.created_at, "HH:mm", l)}</p>
                </div>
                {(mine || g.isAdmin) && <button aria-label={t("Mesajı sil", "Delete message")} onClick={async () => { if (await confirm({ title: t("Mesaj silinsin mi?", "Delete this message?"), action: t("Sil", "Delete") })) await act(sb().from("messages").delete().eq("id", m.id), ["messages"]); }} className="grid size-8 place-items-center rounded-lg text-muted opacity-0 hover:text-bad focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-60"><Trash2 className="size-4" /></button>}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {ref && <div className="flex items-center gap-2 border-t bg-raised/60 px-3 py-2 text-sm"><CornerDownRight className="size-4 text-primary" /><span className="min-w-0 flex-1 truncate"><span className="text-muted">{t("Yanıtlanan", "Replying to")} {KIND[ref.kind][l].toLocaleLowerCase(l)}: </span><b>{ref.label}</b></span><button type="button" onClick={() => setRef(null)} aria-label={t("Yanıtı kaldır", "Remove reply")} className="grid size-8 place-items-center rounded-full hover:bg-surface"><X className="size-4" /></button></div>}
      <form onSubmit={send} className="flex items-end gap-2 border-t p-3">
        {refs && <Button type="button" variant="outline" size="icon" aria-label={t("Bir plana ya da harcamaya yanıt ver", "Reply to a plan or expense")} onClick={() => setPick(true)}><Link2 /></Button>}
        <Textarea aria-label={t("Mesaj", "Message")} rows={1} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} placeholder={t("Mesaj yaz", "Write a message")} className="max-h-32 min-h-11 resize-none" />
        <Button type="submit" size="icon" busy={busy} disabled={!body.trim()} aria-label={t("Gönder", "Send")}>{!busy && <Send />}</Button>
      </form>
      {refs && <Modal open={pick} onOpenChange={setPick} title={t("Neye yanıt veriyorsun?", "What are you replying to?")}>
        <Input aria-label={t("Ara", "Search")} placeholder={t("Plan, harcama, otel ya da mekân ara", "Search plans, expenses, hotels, places")} value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
        <ul className="grid max-h-[55dvh] gap-1 overflow-y-auto">{refs.filter((r) => r.label.toLocaleLowerCase(l).includes(q.toLocaleLowerCase(l))).slice(0, 80).map((r) => <li key={r.kind + r.id}><button type="button" onClick={() => { setRef(r); setPick(false); setQ(""); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-raised"><Badge>{KIND[r.kind][l]}</Badge><span className="truncate">{r.label}</span></button></li>)}</ul>
      </Modal>}
    </Panel>
  );
}
const KIND: Record<NonNullable<Message["ref_kind"]>, { tr: string; en: string }> = { activity: { tr: "Plan", en: "Plan" }, expense: { tr: "Harcama", en: "Expense" }, hotel: { tr: "Otel", en: "Hotel" }, place: { tr: "Mekân", en: "Place" } };

export function Announcements({ g }: { g: GroupInfo }) {
  const { t, l } = useI18n(), gid = g.group!.id, [edit, setEdit] = useState<Partial<Announcement> | null>(null), confirm = useConfirm();
  const { rows } = useTable<Announcement>("announcements", { group_id: gid }, { order: "created_at", desc: true });
  const list = [...rows].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return (
    <>
      <SectionHead title={t("Duyurular", "Announcements")}>{g.isAdmin && <Button onClick={() => setEdit({})}>{t("Duyuru yaz", "Write an announcement")}</Button>}</SectionHead>
      {!list.length ? <Empty icon={Megaphone} title={t("Henüz duyuru yok", "No announcements yet")} body={t("Yöneticiler burada herkesin görmesi gereken haberleri paylaşır.", "Admins post news here that everyone should see.")} /> : (
        <ul className="grid gap-3">{list.map((a) => <li key={a.id}><Panel><div className="flex items-start justify-between gap-3"><div><h3 className="flex flex-wrap items-center gap-2">{a.title}{a.pinned && <Badge tone="accent"><Pin />{t("Sabit", "Pinned")}</Badge>}</h3><p className="text-[13px] text-muted">{g.userName(a.created_by)}, {fmt(a.created_at, "d MMM HH:mm", l)}</p></div>
          {g.isAdmin && <Menu label={t("Duyuru işlemleri", "Announcement actions")} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: () => setEdit(a) }, { label: a.pinned ? t("Sabitlemeyi kaldır", "Unpin") : t("Sabitle", "Pin"), icon: Pin, onSelect: () => void act(sb().from("announcements").update({ pinned: !a.pinned }).eq("id", a.id), ["announcements"]) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t("Duyuru silinsin mi?", "Delete this announcement?"), action: t("Sil", "Delete") })) await act(sb().from("announcements").delete().eq("id", a.id), ["announcements"]); } }]} />}</div>
          {a.body && <p className="mt-3 whitespace-pre-wrap">{a.body}</p>}</Panel></li>)}</ul>
      )}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? t("Duyuruyu düzenle", "Edit announcement") : t("Yeni duyuru", "New announcement")}>
        {edit && <EntityForm initial={{ ...edit }} submit={edit.id ? t("Kaydet", "Save") : t("Yayınla", "Publish")} fields={[{ name: "title", label: t("Başlık", "Title"), type: "text", required: true, max: 160 }, { name: "body", label: t("Metin", "Text"), type: "textarea", max: 4000 }, { name: "pinned", label: t("Üste sabitle", "Pin to the top"), type: "toggle" }]}
          onSubmit={async (v) => { const q = sb().from("announcements"); if (await act(edit.id ? q.update(v).eq("id", edit.id) : q.insert({ ...v, group_id: gid }), ["announcements"], edit.id ? t("Kaydedildi", "Saved") : t("Yayınlandı", "Published"))) { setEdit(null); flushNotifications(); } }} />}
      </Modal>
    </>
  );
}
