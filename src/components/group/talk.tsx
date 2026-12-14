"use client";
import { Megaphone, MessageCircle, Pencil, Pin, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EntityForm } from "@/components/entity-form";
import { Button } from "@/components/ui/button";
import { Modal, useConfirm } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Avatar, Badge, Empty, Menu, Panel, SectionHead } from "@/components/ui/misc";
import { act, api, useTable } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useMe, type GroupInfo } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import type { Announcement, Message } from "@/lib/types";
import { cn } from "@/lib/utils";

export const flushNotifications = () => void api("/api/notify", {}).catch(() => {});

export function Chat({ g }: { g: GroupInfo }) {
  const { t, l } = useI18n(), { uid } = useMe(), gid = g.group!.id, [body, setBody] = useState(""), [busy, setBusy] = useState(false), end = useRef<HTMLDivElement>(null), confirm = useConfirm();
  const { rows } = useTable<Message>("messages", { group_id: gid }, { order: "created_at", desc: true, limit: 200 });
  const list = [...rows].reverse(), last = rows[0]?.id;
  useEffect(() => { end.current?.parentElement?.scrollTo({ top: 1e9 }); }, [last]);
  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    if (await act(sb().from("messages").insert({ group_id: gid, body: body.trim() }), ["messages"])) setBody("");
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
                  <p className="whitespace-pre-wrap break-words">{m.body}</p><p className="text-right text-[11px] opacity-75">{fmt(m.created_at, "HH:mm", l)}</p>
                </div>
                {(mine || g.isAdmin) && <button aria-label={t("Mesajı sil", "Delete message")} onClick={async () => { if (await confirm({ title: t("Mesaj silinsin mi?", "Delete this message?"), action: t("Sil", "Delete") })) await act(sb().from("messages").delete().eq("id", m.id), ["messages"]); }} className="grid size-8 place-items-center rounded-lg text-muted opacity-0 hover:text-bad focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-60"><Trash2 className="size-4" /></button>}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="flex items-end gap-2 border-t p-3">
        <Textarea aria-label={t("Mesaj", "Message")} rows={1} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} placeholder={t("Mesaj yaz", "Write a message")} className="max-h-32 min-h-11 resize-none" />
        <Button type="submit" size="icon" busy={busy} disabled={!body.trim()} aria-label={t("Gönder", "Send")}>{!busy && <Send />}</Button>
      </form>
    </Panel>
  );
}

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
