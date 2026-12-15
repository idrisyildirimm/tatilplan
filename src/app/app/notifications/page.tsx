"use client";
import { Banknote, Bell, CalendarClock, CheckCheck, ListTodo, Megaphone, Plane, Trash2, UserMinus, UserPlus, Vote } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Empty, Loading, Segmented } from "@/components/ui/misc";
import { act, useTable } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { notificationText } from "@/lib/labels";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import type { Notification } from "@/lib/types";
import { cn, safePath } from "@/lib/utils";

const icon = (k: string) => (/payment|settlement/.test(k) ? Banknote : k === "poll" ? Vote : /announcement|broadcast/.test(k) ? Megaphone : /transport|trip/.test(k) ? Plane : k === "task" || k === "docs_missing" ? ListTodo : /activity|program|hotel/.test(k) ? CalendarClock : /member_(added|joined)/.test(k) ? UserPlus : /member_(removed|left)/.test(k) ? UserMinus : Bell);
export default function Notifications() {
  const { t, l } = useI18n(), { uid } = useMe(), [f, setF] = useState<"all" | "new">("all"), { rows, loading } = useTable<Notification>("notifications", { user_id: uid }, { order: "created_at", desc: true, limit: 100 }), unread = rows.filter((n) => !n.read_at), list = f === "new" ? unread : rows, q = () => sb().from("notifications");
  const read = (ids: string[]) => act(q().update({ read_at: new Date().toISOString() }).in("id", ids), ["notifications"]);
  return (
    <div className="mx-auto max-w-2xl">
      <h1>{t("Bildirimler", "Notifications")}</h1>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3"><Segmented label={t("Filtre", "Filter")} value={f} onChange={setF} items={[{ value: "all", label: t("Hepsi", "All") }, { value: "new", label: t(`Okunmamış (${unread.length})`, `Unread (${unread.length})`) }]} /><div className="flex gap-2">{unread.length > 0 && <Button variant="outline" size="sm" onClick={() => void read(unread.map((n) => n.id))}><CheckCheck />{t("Hepsini okundu yap", "Mark all as read")}</Button>}<Button asChild variant="ghost" size="sm"><Link href="/app/profile#bildirimler">{t("Bildirim ayarları", "Notification settings")}</Link></Button></div></div>
      {loading ? <Loading /> : !list.length ? <Empty icon={Bell} title={t("Yeni bir şey yok", "Nothing new")} body={t("Ödeme tarihleri, duyurular ve program değişiklikleri burada görünür.", "Payment dates, announcements and programme changes appear here.")} /> : <ul className="divide-y overflow-hidden rounded-panel border bg-surface">{list.map((n) => { const x = notificationText(n, l), I = icon(n.type); return <li key={n.id} className={cn("flex items-start", !n.read_at && "bg-primary/6")}><Link href={safePath(n.link, "/app/notifications")} onClick={() => { if (!n.read_at) void read([n.id]); }} className="flex min-w-0 flex-1 gap-3.5 p-4 hover:bg-raised/60"><I className={cn("mt-0.5 size-5 shrink-0", n.type === "payment_overdue" ? "text-bad" : "text-primary")} /><span className="min-w-0"><b className="block">{x.title}{!n.read_at && <span className="sr-only"> ({t("okunmadı", "unread")})</span>}</b><span className="block break-words text-muted">{x.body}</span><span className="text-[13px] text-muted">{fmt(n.created_at, "d MMM HH:mm", l)}</span></span></Link><Button variant="ghost" size="iconSm" className="m-3 text-muted" aria-label={t("Bildirimi sil", "Delete notification")} onClick={() => void act(q().delete().eq("id", n.id), ["notifications"])}><Trash2 /></Button></li>; })}</ul>}
    </div>
  );
}
