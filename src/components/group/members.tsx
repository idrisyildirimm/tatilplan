"use client";
import { Baby, Copy, Heart, LogOut, Mail, Pencil, QrCode, Shield, ShieldOff, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CoverPicker } from "@/components/cover";
import { EntityForm } from "@/components/entity-form";
import { Button } from "@/components/ui/button";
import { Modal, useConfirm } from "@/components/ui/dialog";
import { Avatar, Badge, Menu, Panel, SectionHead } from "@/components/ui/misc";
import { act, purge, useTable } from "@/lib/data";
import { fmt } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { useMe, type GroupInfo } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import type { Invite, Party, Traveler } from "@/lib/types";

export function Members({ g }: { g: GroupInfo }) {
  const { t } = useI18n(), { uid } = useMe(), gid = g.group!.id, confirm = useConfirm(), [invite, setInvite] = useState(false), [add, setAdd] = useState(false), [trav, setTrav] = useState<Partial<Traveler> | null>(null), [party, setParty] = useState<Partial<Party> | null>(null);
  const extras = g.travelers.filter((x) => !g.members.some((m) => m.user_id === x.user_id));
  const partyOf = (x?: Traveler) => g.parties.find((p) => p.id === x?.party_id);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <SectionHead title={t(`${g.members.length} üye`, `${g.members.length} members`)}>{g.isAdmin && <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setAdd(true)}><Mail />{t("Kişi ekle", "Add person")}</Button><Button onClick={() => setInvite(true)}><UserPlus />{t("Davet et", "Invite")}</Button></div>}</SectionHead>
        <Panel className="p-1! sm:p-2!"><ul className="divide-y">{g.members.map((m) => { const x = g.travelers.find((y) => y.user_id === m.user_id); return (
          <li key={m.user_id} className="flex items-center gap-3 p-3"><Avatar name={g.userName(m.user_id)} src={m.profiles?.avatar_url} className="size-11" /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{g.userName(m.user_id)}{m.user_id === uid && <span className="font-normal text-muted"> ({t("sen", "you")})</span>}</p><p className="truncate text-sm text-muted">{[partyOf(x)?.name, m.profiles?.preferences].filter(Boolean).join(", ") || t("Tek kişi", "Single")}</p></div>
            {m.role === "admin" && <Badge tone="primary"><Shield />{t("Yönetici", "Admin")}</Badge>}
            {g.isAdmin && <Menu label={t(`${g.userName(m.user_id)} için işlemler`, `Actions for ${g.userName(m.user_id)}`)} actions={[
              x && { label: t("Çift / aile seç", "Set couple or family"), icon: Heart, onSelect: () => setTrav(x) },
              { label: m.role === "admin" ? t("Yöneticiliği al", "Remove as admin") : t("Yönetici yap", "Make admin"), icon: m.role === "admin" ? ShieldOff : Shield, onSelect: () => void act(sb().from("group_members").update({ role: m.role === "admin" ? "member" : "admin" }).eq("group_id", gid).eq("user_id", m.user_id), ["group_members"]) },
              m.user_id !== uid && { label: t("Gruptan çıkar", "Remove from group"), icon: UserMinus, danger: true, onSelect: async () => { if (await confirm({ title: t(`${g.userName(m.user_id)} gruptan çıkarılsın mı?`, `Remove ${g.userName(m.user_id)}?`), body: t("Harcama geçmişi korunur, gruba erişimi kapanır.", "Expense history stays; access to the group ends."), action: t("Çıkar", "Remove") })) await act(sb().from("group_members").delete().eq("group_id", gid).eq("user_id", m.user_id), ["group_members"]); } }]} />}</li>); })}</ul></Panel>
      </div>
      <div className="grid gap-6">
        <div><SectionHead title={t("Çiftler ve aileler", "Couples and families")}>{g.isAdmin && <Button variant="outline" size="sm" onClick={() => setParty({ kind: "couple" })}>{t("Ekle", "Add")}</Button>}</SectionHead>
          {!g.parties.length ? <p className="text-muted">{t("Çift ya da aileleri tanımlarsan masraflar hane bazında da bölünebilir.", "Define couples and families to split costs per household.")}</p> : <ul className="grid gap-2">{g.parties.map((p) => <li key={p.id} className="flex items-center gap-3 rounded-xl border bg-surface p-3">{p.kind === "couple" ? <Heart className="size-5 text-accent" /> : <Users className="size-5 text-accent" />}<div className="flex-1"><p className="font-semibold">{p.name}</p><p className="text-sm text-muted">{g.travelers.filter((x) => x.party_id === p.id).map((x) => x.name).join(", ") || t("Henüz kimse yok", "Nobody yet")}</p></div>
            {g.isAdmin && <Menu label={t(`${p.name} için işlemler`, `Actions for ${p.name}`)} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: () => setParty(p) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t(`${p.name} silinsin mi?`, `Delete ${p.name}?`), body: t("Kişiler grupta kalır, yalnızca bağları kaldırılır.", "The people stay in the group, only the link is removed."), action: t("Sil", "Delete") })) await act(sb().from("parties").delete().eq("id", p.id), ["parties", "travelers"]); } }]} />}</li>)}</ul>}</div>
        <div><SectionHead title={t("Hesabı olmayan katılımcılar", "Travellers without an account")}>{g.isAdmin && <Button variant="outline" size="sm" onClick={() => setTrav({ kind: "child" })}>{t("Ekle", "Add")}</Button>}</SectionHead>
          {!extras.length ? <p className="text-muted">{t("Çocuklar ya da uygulamayı kullanmayan kişiler için.", "For children or people who do not use the app.")}</p> : <ul className="grid gap-2">{extras.map((x) => <li key={x.id} className="flex items-center gap-3 rounded-xl border bg-surface p-3"><Avatar name={x.name} /><div className="flex-1"><p className="font-semibold">{x.name}</p><p className="text-sm text-muted">{[x.kind === "child" ? t("Çocuk", "Child") : t("Yetişkin", "Adult"), partyOf(x)?.name].filter(Boolean).join(", ")}</p></div>{x.kind === "child" && <Baby className="size-5 text-muted" />}
            {g.isAdmin && <Menu label={t(`${x.name} için işlemler`, `Actions for ${x.name}`)} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: () => setTrav(x) }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t(`${x.name} silinsin mi?`, `Delete ${x.name}?`), action: t("Sil", "Delete") })) await act(sb().from("travelers").delete().eq("id", x.id), ["travelers"]); } }]} />}</li>)}</ul>}</div>
      </div>
      <Modal open={!!trav} onOpenChange={(o) => !o && setTrav(null)} title={trav?.id ? trav.name! : t("Katılımcı ekle", "Add a traveller")}>{trav && <EntityForm initial={{ ...trav }} submit={t("Kaydet", "Save")} fields={[!trav.user_id && { name: "name", label: t("Ad", "Name"), type: "text", required: true, max: 120 }, !trav.user_id && { name: "kind", label: t("Yaş grubu", "Age group"), type: "select", options: [{ value: "adult", label: t("Yetişkin", "Adult") }, { value: "child", label: t("Çocuk", "Child") }] }, { name: "party_id", label: t("Çift / aile", "Couple or family"), type: "select", empty: t("Yok", "None"), options: g.parties.map((p) => ({ value: p.id, label: p.name })) }]}
        onSubmit={async (v) => { const q = sb().from("travelers"); if (await act(trav.id ? q.update(v).eq("id", trav.id) : q.insert({ ...v, group_id: gid }), ["travelers"], t("Kaydedildi", "Saved"))) setTrav(null); }} />}</Modal>
      <Modal open={!!party} onOpenChange={(o) => !o && setParty(null)} title={party?.id ? party.name! : t("Çift ya da aile", "Couple or family")}>{party && <EntityForm initial={{ ...party, people: g.travelers.filter((x) => party.id && x.party_id === party.id).map((x) => x.id) }} submit={t("Kaydet", "Save")} fields={[{ name: "name", label: t("Ad", "Name"), type: "text", required: true, max: 80, placeholder: t("Yılmaz ailesi", "The Yılmaz family") }, { name: "kind", label: t("Tür", "Type"), type: "select", options: [{ value: "couple", label: t("Çift", "Couple") }, { value: "family", label: t("Aile", "Family") }] }, { name: "people", label: t("Kişiler", "People"), type: "people", people: g.travelers.filter((x) => !x.party_id || x.party_id === party.id) }]}
        onSubmit={async ({ people, ...v }) => { const { data, error } = party.id ? await sb().from("parties").update(v).eq("id", party.id).select().single() : await sb().from("parties").insert({ ...v, group_id: gid }).select().single(); if (error) throw new Error(error.message); const ids = people as string[]; const out = g.travelers.filter((x) => x.party_id === data.id && !ids.includes(x.id)).map((x) => x.id);
          const ok = (!out.length || (await act(sb().from("travelers").update({ party_id: null }).in("id", out)))) && (!ids?.length || (await act(sb().from("travelers").update({ party_id: data.id }).in("id", ids)))); await act(Promise.resolve({ error: null }), ["parties", "travelers"]); if (ok) setParty(null); }} />}</Modal>
      {g.isAdmin && <InviteDialog gid={gid} name={g.group!.name} open={invite} onOpenChange={setInvite} />}
      {g.isAdmin && <AddByEmail gid={gid} open={add} onOpenChange={setAdd} invite={() => { setAdd(false); setInvite(true); }} />}
    </div>
  );
}

/** Adds someone who already has an account. They get a notification; people without an account need the invite link. */
function AddByEmail({ gid, open, onOpenChange, invite }: { gid: string; open: boolean; onOpenChange: (o: boolean) => void; invite: () => void }) {
  const { t } = useI18n(), [missing, setMissing] = useState("");
  return (
    <Modal open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setMissing(""); }} title={t("Gruba kişi ekle", "Add someone to the group")} description={t("TATİLPLANLA hesabı olan birini e-posta adresiyle ekle. Eklenen kişiye bildirim gider.", "Add someone who has a TATİLPLANLA account by their email. They get a notification.")}>
      <EntityForm key={String(open)} initial={{ email: "" }} submit={t("Ekle", "Add")} fields={[{ name: "email", label: t("E-posta", "Email"), type: "email", required: true, max: 200 }]} onSubmit={async (v) => {
        const email = String(v.email).trim(), { data, error } = await sb().rpc("add_member_by_email", { p_group: gid, p_email: email });
        if (error) throw new Error(error.message);
        if (data === "not_found") { setMissing(email); return; }
        await act(Promise.resolve({ error: null }), ["group_members", "travelers"], data === "already" ? t("Bu kişi zaten grupta", "Already in the group") : t("Gruba eklendi, bildirim gönderildi", "Added and notified"));
        onOpenChange(false);
      }} />
      {missing && <div role="status" className="mt-4 grid gap-3 rounded-xl bg-raised p-4 text-sm"><p>{t(`${missing} adresiyle kayıtlı bir hesap yok. Davet bağlantısı gönder, kaydolunca gruba katılır.`, `No account uses ${missing}. Send an invite link; they join the group when they sign up.`)}</p><Button variant="outline" size="sm" className="justify-self-start" onClick={invite}><UserPlus />{t("Davet bağlantısı oluştur", "Create an invite link")}</Button></div>}
    </Modal>
  );
}

function InviteDialog({ gid, name, open, onOpenChange }: { gid: string; name: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, l } = useI18n(), [qr, setQr] = useState("");
  const { rows } = useTable<Invite>("group_invites", { group_id: gid, }, { order: "created_at", desc: true, skip: !open });
  const inv = rows.find((i) => !i.revoked && new Date(i.expires_at) > new Date() && (i.max_uses === null || i.uses < i.max_uses));
  const url = inv ? `${location.origin}/join/${inv.code}` : "";
  useEffect(() => { if (url) void QRCode.toDataURL(url, { margin: 1, width: 440, color: { dark: "#12213a", light: "#ffffff" } }).then(setQr); }, [url]);
  const create = () => act(sb().from("group_invites").insert({ group_id: gid }), ["group_invites"]);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("Arkadaşlarını davet et", "Invite your friends")}>
      {!inv ? <div className="grid justify-items-center gap-4 py-6 text-center"><QrCode className="size-10 text-primary" /><p className="text-muted">{t("14 gün geçerli bir davet bağlantısı ve QR kod oluştur.", "Create an invite link and QR code, valid for 14 days.")}</p><Button onClick={create}>{t("Davet oluştur", "Create invite")}</Button></div> : (
        <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
          {qr && <img src={qr} alt={t("Davet QR kodu", "Invite QR code")} className="mx-auto size-52 rounded-xl border" />}
          <div className="grid content-start gap-3"><p className="break-all rounded-xl bg-raised p-3 text-sm">{url}</p><p className="text-sm text-muted">{t(`${fmt(inv.expires_at, "d MMMM", l)} tarihine kadar geçerli. ${inv.uses} kişi kullandı.`, `Valid until ${fmt(inv.expires_at, "d MMMM", l)}. Used ${inv.uses} times.`)}</p>
            <Button onClick={async () => { await navigator.clipboard.writeText(url); toast.success(t("Bağlantı kopyalandı", "Link copied")); }}><Copy />{t("Bağlantıyı kopyala", "Copy link")}</Button>
            <Button asChild variant="outline"><a target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(t(`${name} grubuna TATİLPLANLA'da katıl: ${url}`, `Join ${name} on TATİLPLANLA: ${url}`))}`}>{t("WhatsApp'ta paylaş", "Share on WhatsApp")}</a></Button>
            <Button variant="ghost" className="text-bad" onClick={() => void act(sb().from("group_invites").update({ revoked: true }).eq("id", inv.id), ["group_invites"], t("Bağlantı iptal edildi", "Link cancelled"))}>{t("Bu bağlantıyı iptal et", "Cancel this link")}</Button></div>
        </div>
      )}
    </Modal>
  );
}

export function GroupSettings({ g }: { g: GroupInfo }) {
  const { t } = useI18n(), { uid } = useMe(), group = g.group!, confirm = useConfirm(), router = useRouter();
  const leave = async () => { if (await confirm({ title: t("Gruptan ayrılmak istiyor musun?", "Leave this group?"), body: t("Tatillerine ve belgelerine erişimin kapanır. Geri dönmek için yeni davet gerekir.", "You lose access to its trips and documents. You need a new invite to return."), action: t("Ayrıl", "Leave") }) && (await act(sb().from("group_members").delete().eq("group_id", group.id).eq("user_id", uid), ["groups", "trips"]))) router.replace("/app/groups"); };
  const remove = async () => {
    if (!(await confirm({ title: t(`${group.name} tamamen silinsin mi?`, `Delete ${group.name} completely?`), body: t("Bütün tatiller, harcamalar, belgeler ve anılar herkes için kalıcı olarak silinir.", "Every trip, expense, document and memory is deleted for everyone, permanently."), action: t("Kalıcı olarak sil", "Delete permanently") }))) return;
    if (await act(purge("group", group.id), ["trips", "groups"])) router.replace("/app/groups");
  };
  return (
    <div className="grid max-w-2xl gap-6">
      {g.isAdmin && <Panel><h2 className="mb-4">{t("Grup bilgileri", "Group details")}</h2><EntityForm initial={{ name: group.name, description: group.description }} submit={t("Kaydet", "Save")} fields={[{ name: "name", label: t("Grup adı", "Group name"), type: "text", required: true, max: 80 }, { name: "description", label: t("Açıklama", "Description"), type: "textarea", max: 500 }]} onSubmit={async (v) => { await act(sb().from("groups").update(v).eq("id", group.id), ["groups"], t("Kaydedildi", "Saved")); }} />
        <div className="mt-3"><CoverPicker query="" folder={group.id} onPick={(url) => void act(sb().from("groups").update({ cover_url: url }).eq("id", group.id), ["groups"], t("Kapak değişti", "Cover changed"))} trigger={<Button variant="outline">{t("Kapak fotoğrafını değiştir", "Change cover photo")}</Button>} /></div></Panel>}
      <Panel><h2>{t("Paket", "Plan")}</h2><p className="mt-1 text-muted">{group.plan_id === "premium" ? "Premium" : t("Ücretsiz paket. Şu anda bütün özellikler açık.", "Free plan. All features are currently included.")}</p></Panel>
      <Panel className="grid gap-3"><h2>{t("Gruptan çık", "Leave the group")}</h2><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={leave}><LogOut />{t("Gruptan ayrıl", "Leave group")}</Button>{g.isAdmin && <Button variant="danger" onClick={remove}><Trash2 />{t("Grubu sil", "Delete group")}</Button>}</div></Panel>
      <p className="text-sm text-muted"><Link className="font-semibold text-primary" href="/app/trips">{t("Grubun tatillerine git", "Go to the group's trips")}</Link></p>
    </div>
  );
}
