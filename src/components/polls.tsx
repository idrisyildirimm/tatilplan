"use client";
import { EyeOff, Lock, Plus, Trash2, Vote, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { act, explain, invalidate, useTable } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { POLL_KINDS, options } from "@/lib/labels";
import { useMe, type GroupInfo } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import type { Poll, PollKind } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EntityForm } from "./entity-form";
import { flushNotifications } from "./group/talk";
import { Button } from "./ui/button";
import { Modal, useConfirm } from "./ui/dialog";
import { Input } from "./ui/input";
import { Badge, Empty, Loading, Menu, People, SectionHead } from "./ui/misc";

export interface PollSeed { kind: PollKind; question?: string; options: { label: string; detail?: string; ref_id?: string }[] }
export const usePolls = (match: Record<string, string | undefined>) => useTable<Poll>("polls", match, { select: "*, poll_options(*), poll_votes(*)", order: "created_at", desc: true, also: ["poll_options"] });
export const pollOpen = (p: Poll) => !p.closed && (!p.closes_at || new Date(p.closes_at) > new Date());

export function Polls({ g, groupId, tripId, seeds }: { g: GroupInfo; groupId: string; tripId?: string; seeds?: Partial<Record<PollKind, PollSeed["options"]>> }) {
  const { t } = useI18n(), [open, setOpen] = useState(false), { rows, loading } = usePolls(tripId ? { trip_id: tripId } : { group_id: groupId });
  const live = rows.filter(pollOpen), done = rows.filter((p) => !pollOpen(p));
  return (
    <>
      <SectionHead title={t("Oylamalar", "Polls")}><Button onClick={() => setOpen(true)}>{t("Oylama başlat", "Start a poll")}</Button></SectionHead>
      {loading ? <Loading /> : !rows.length ? <Empty icon={Vote} title={t("Henüz oylama yok", "No polls yet")} body={t("Şehir, otel, tarih ya da akşam yemeği: kararı gruba sor.", "City, hotel, dates or dinner: ask the group.")} /> : <div className="grid items-start gap-4 md:grid-cols-2">{[...live, ...done].map((p) => <PollCard key={p.id} p={p} g={g} />)}</div>}
      <PollDialog open={open} onOpenChange={setOpen} groupId={groupId} tripId={tripId} seeds={seeds} />
    </>
  );
}

export function PollCard({ p, g }: { p: Poll; g: GroupInfo }) {
  const { t, l } = useI18n(), { uid } = useMe(), confirm = useConfirm(), [busy, setBusy] = useState(false);
  const open = pollOpen(p), mine = p.poll_votes.filter((v) => v.user_id === uid).map((v) => v.option_id), opts = [...p.poll_options].sort((a, b) => a.position - b.position), top = Math.max(...opts.map((o) => o.vote_count)), canManage = g.isAdmin || p.created_by === uid;
  async function vote(id: string) {
    const next = p.multiple ? (mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id]) : mine.includes(id) ? [] : [id];
    setBusy(true); await act(sb().rpc("cast_vote", { p_poll: p.id, p_options: next }), ["polls"]); setBusy(false);
  }
  return (
    <article className="rounded-panel border bg-surface p-5">
      <div className="flex items-start justify-between gap-3"><h3 className="text-lg">{p.question}</h3>
        {canManage && <Menu label={t("Oylama işlemleri", "Poll actions")} actions={[!p.closed && { label: t("Oylamayı kapat", "Close poll"), icon: Lock, onSelect: () => void act(sb().from("polls").update({ closed: true }).eq("id", p.id), ["polls"]) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t("Oylama silinsin mi?", "Delete this poll?"), action: t("Sil", "Delete") })) await act(sb().from("polls").delete().eq("id", p.id), ["polls"]); } }]} />}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge>{POLL_KINDS[p.kind][l]}</Badge>{p.anonymous && <Badge><EyeOff />{t("Anonim", "Anonymous")}</Badge>}{p.multiple && <Badge>{t("Çoklu seçim", "Multiple choice")}</Badge>}{!open && <Badge tone="warn"><Lock />{t("Kapandı", "Closed")}</Badge>}</div>
      <ul className="mt-4 grid gap-2">{opts.map((o) => {
        const on = mine.includes(o.id), pct = p.voter_count ? Math.round((o.vote_count / p.voter_count) * 100) : 0, voters = p.anonymous ? [] : p.poll_votes.filter((v) => v.option_id === o.id);
        return <li key={o.id}><button disabled={!open || busy} aria-pressed={on} onClick={() => void vote(o.id)} className={cn("relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left disabled:cursor-default", on && "border-primary")}>
          <span aria-hidden className={cn("absolute inset-y-0 left-0 transition-[width] duration-500", o.vote_count === top && top > 0 ? "bg-primary/18" : "bg-raised")} style={{ width: `${pct}%` }} />
          <span className="relative flex items-center justify-between gap-3"><span className="min-w-0"><span className={cn("block", on && "font-semibold")}>{o.label}</span>{o.detail && <span className="block text-[13px] text-muted">{o.detail}</span>}</span><span className="flex shrink-0 items-center gap-2">{voters.length > 0 && <People people={voters.map((v) => ({ name: g.userName(v.user_id), src: g.avatar(v.user_id) }))} max={3} />}<span className="num text-sm font-semibold">{o.vote_count} <span className="font-normal text-muted">(%{pct})</span></span></span></span></button></li>;
      })}</ul>
      <p className="mt-3 text-[13px] text-muted">{t(`${p.voter_count} / ${g.members.length} kişi oy verdi`, `${p.voter_count} of ${g.members.length} voted`)}{p.closes_at && open && t(`, ${fmt(p.closes_at, "d MMM HH:mm", l)} kapanır`, `, closes ${fmt(p.closes_at, "d MMM HH:mm", l)}`)}</p>
    </article>
  );
}

export function PollDialog({ open, onOpenChange, groupId, tripId, seeds, initial }: { open: boolean; onOpenChange: (o: boolean) => void; groupId: string; tripId?: string; seeds?: Partial<Record<PollKind, PollSeed["options"]>>; initial?: PollSeed }) {
  const { t, l } = useI18n();
  const blank = [{ label: "" }, { label: "" }] as PollSeed["options"], [opts, setOpts] = useState<PollSeed["options"]>(initial?.options ?? blank);
  const close = (o: boolean) => { onOpenChange(o); if (!o) setOpts(initial?.options ?? blank); };
  return (
    <Modal open={open} onOpenChange={close} title={t("Yeni oylama", "New poll")}>
      <EntityForm initial={{ kind: initial?.kind ?? "custom", question: initial?.question ?? "" }} submit={t("Oylamayı başlat", "Start the poll")}
        fields={[{ name: "question", label: t("Soru", "Question"), type: "text", required: true, max: 300, placeholder: t("Hangi otelde kalalım?", "Which hotel should we pick?") }, { name: "kind", label: t("Konu", "Topic"), type: "select", options: options(POLL_KINDS, l), half: true }, { name: "closes_at", label: t("Bitiş (isteğe bağlı)", "Closes (optional)"), type: "datetime-local", half: true }, { name: "anonymous", label: t("Anonim oylama", "Anonymous voting"), hint: t("Kimin neye oy verdiğini yöneticiler dahil kimse göremez.", "Nobody can see who voted for what, admins included."), type: "toggle" }, { name: "multiple", label: t("Birden fazla seçenek işaretlenebilsin", "Allow several choices"), type: "toggle" }]}
        onSubmit={async (v) => {
          const list = opts.filter((o) => o.label.trim());
          if (list.length < 2) { toast.error(t("En az iki seçenek yaz.", "Add at least two options.")); return; }
          const { error } = await sb().rpc("create_poll", { p: { ...v, closes_at: v.closes_at ? new Date(v.closes_at as string).toISOString() : null, group_id: groupId, trip_id: tripId ?? null, options: list } });
          if (error) { toast.error(explain(error.message)); return; }
          toast.success(t("Oylama başladı", "Poll started")); await invalidate("polls"); flushNotifications(); close(false);
        }}>
        {(v) => { const seed = seeds?.[v.kind as PollKind]; return (
          <fieldset><legend className="mb-1.5 text-sm font-medium">{t("Seçenekler", "Options")}</legend>
            {seed && seed.length > 1 && <Button size="sm" variant="outline" className="mb-2" onClick={() => setOpts(seed)}>{t(`Tatildeki ${seed.length} seçeneği kullan`, `Use the ${seed.length} options in this trip`)}</Button>}
            <div className="grid gap-2">{opts.map((o, i) => <div key={i} className="flex gap-1"><Input aria-label={t(`${i + 1}. seçenek`, `Option ${i + 1}`)} maxLength={200} value={o.label} placeholder={t(`${i + 1}. seçenek`, `Option ${i + 1}`)} onChange={(e) => setOpts(opts.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />{opts.length > 2 && <Button variant="ghost" size="icon" aria-label={t("Seçeneği kaldır", "Remove option")} onClick={() => setOpts(opts.filter((_, k) => k !== i))}><X /></Button>}</div>)}</div>
            {opts.length < 20 && <Button size="sm" variant="ghost" className="mt-2" onClick={() => setOpts([...opts, { label: "" }])}><Plus />{t("Seçenek ekle", "Add option")}</Button>}</fieldset>); }}
      </EntityForm>
    </Modal>
  );
}
