"use client";
import { BellRing, Camera, ChevronRight, Download, KeyRound, LogOut, Shield, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EntityForm } from "@/components/entity-form";
import { LocaleSwitch, ThemeSwitch } from "@/components/switches";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { Avatar, Loading, Panel, Toggle } from "@/components/ui/misc";
import { act, api, explain } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/me";
import { CURRENCIES } from "@/lib/money";
import { publicUrl, sb } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

interface InstallEvent extends Event { prompt: () => Promise<void> }
export default function ProfilePage() {
  const { uid, email, profile: p, signOut } = useMe(), { t, l } = useI18n(), [busy, setBusy] = useState(false), confirm = useConfirm();
  const save = (v: Partial<Profile>, ok = true) => act(sb().from("profiles").update(v).eq("id", uid), ["profiles"], ok ? t("Kaydedildi", "Saved") : undefined);
  async function avatar(file?: File) {
    if (!file) return;
    setBusy(true);
    const path = `${uid}/${crypto.randomUUID()}.${file.type.split("/")[1]}`, { error } = await sb().storage.from("avatars").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    if (error) toast.error(explain(error.message));
    else if (await save({ avatar_url: publicUrl("avatars", path) })) { const { data } = await sb().storage.from("avatars").list(uid); const old = (data ?? []).map((x) => `${uid}/${x.name}`).filter((x) => x !== path); if (old.length) await sb().storage.from("avatars").remove(old); }
    setBusy(false);
  }
  async function remove() {
    if (!(await confirm({ title: t("Hesabın kalıcı olarak silinsin mi?", "Delete your account permanently?"), body: t("Profilin, yüklediğin belgeler ve fotoğraflar silinir. Grupların ortak harcama kayıtlarında adın kalır.", "Your profile, documents and photos are deleted. Your name stays in the groups' shared expense records."), action: t("Hesabımı sil", "Delete my account") }))) return;
    const r = await fetch("/api/account", { method: "DELETE" });
    if (!r.ok) { toast.error(explain((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`)); return; }
    await signOut();
  }
  if (!p) return <Loading />;
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div className="flex items-center gap-5"><label className="relative cursor-pointer rounded-full focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring"><Avatar name={p.full_name || email} src={p.avatar_url} className="size-24 text-3xl" /><span className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border-2 border-bg bg-primary text-primary-fg"><Camera className="size-4" /></span><input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp" aria-label={t("Profil fotoğrafı yükle", "Upload a profile photo")} className="sr-only" onChange={(e) => void avatar(e.target.files?.[0])} /></label><div className="min-w-0"><h1 className="truncate">{p.full_name || t("Profilin", "Your profile")}</h1><p className="truncate text-muted">{email}</p></div></div>
      {p.is_platform_admin && <Link href="/app/admin" className="flex items-center gap-4 rounded-panel border bg-surface p-4 hover:bg-raised"><Shield className="size-6 shrink-0 text-accent" /><span className="flex-1"><b className="block">{t("Yönetim paneli", "Admin panel")}</b><span className="text-sm text-muted">{t("Kullanıcılar, istatistikler ve servis anahtarları", "Users, statistics and service keys")}</span></span><ChevronRight className="size-5 text-muted" /></Link>}
      <Panel><h2 className="mb-4">{t("Kişisel bilgiler", "Personal details")}</h2><EntityForm key={p.id} initial={{ ...p }} submit={t("Kaydet", "Save")} fields={[{ name: "full_name", label: t("Ad soyad", "Full name"), type: "text", required: true, max: 120 }, { name: "phone", label: t("Telefon", "Phone"), type: "tel", max: 40, half: true, placeholder: "+90" }, { name: "birth_date", label: t("Doğum tarihi", "Date of birth"), type: "date", half: true }, { name: "default_currency", label: t("Varsayılan para birimi", "Default currency"), type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) }, { name: "preferences", label: t("Tatil tercihlerin", "Travel preferences"), type: "textarea", max: 1000, placeholder: t("Vejetaryenim, erken kalkmayı sevmem, müze severim", "Vegetarian, not an early riser, loves museums"), hint: t("Grup arkadaşların görür, asistan önerilerinde kullanılır.", "Visible to your group and used for assistant suggestions.") }, { name: "emergency_name", label: t("Acil durumda aranacak kişi", "Emergency contact"), type: "text", half: true }, { name: "emergency_phone", label: t("Telefonu", "Their phone"), type: "tel", half: true }]} onSubmit={async (v) => { await save(v as Partial<Profile>); }} /></Panel>
      <Panel id="bildirimler"><h2 className="mb-2">{t("Bildirimler", "Notifications")}</h2><Toggle label={t("E-posta", "Email")} hint={email} checked={p.notify_email} onChange={(v) => void save({ notify_email: v }, false)} /><Push on={p.notify_push} save={(v) => save({ notify_push: v }, false)} uid={uid} /><Toggle label="WhatsApp" hint={p.phone ? t("Site yöneticisi WhatsApp'ı bağladığında çalışır.", "Works once the site admin connects WhatsApp.") : t("Önce telefon numaranı kaydet.", "Save your phone number first.")} disabled={!p.phone} checked={p.notify_whatsapp} onChange={(v) => void save({ notify_whatsapp: v }, false)} /></Panel>
      <Panel className="flex flex-wrap items-center justify-between gap-3"><h2>{t("Dil ve görünüm", "Language and appearance")}</h2><div className="flex items-center gap-1"><LocaleSwitch onChange={(x) => void save({ locale: x }, false)} /><ThemeSwitch /></div></Panel>
      <Install />
      <Panel><h2 className="mb-3">{t("Hesap", "Account")}</h2><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/reset-password"><KeyRound />{t("Şifreyi değiştir", "Change password")}</Link></Button><Button variant="outline" onClick={() => void signOut()}><LogOut />{t("Çıkış yap", "Sign out")}</Button><Button variant="ghost" className="text-bad" onClick={remove}><Trash2 />{t("Hesabımı sil", "Delete my account")}</Button></div><span lang={l} /></Panel>
    </div>
  );
}
const bytes = (s: string) => Uint8Array.from(atob((s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
function Push({ on, save, uid }: { on: boolean; save: (v: boolean) => Promise<boolean>; uid: string }) {
  const { t } = useI18n(), [here, setHere] = useState<boolean | null>(null), [busy, setBusy] = useState(false), ok = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
  useEffect(() => { if (ok) void navigator.serviceWorker.getRegistration().then(async (r) => setHere(!!(await r?.pushManager.getSubscription()))); }, [ok]);
  async function enable() {
    setBusy(true);
    try {
      const r = await navigator.serviceWorker.getRegistration(), { key } = await api<{ key: string | null }>("/api/notify");
      if (!r || !key) toast.info(t("Anlık bildirim bu kurulumda henüz açık değil.", "Push is not available in this installation yet."));
      else if ((await Notification.requestPermission()) !== "granted") toast.error(t("Tarayıcı bildirim izni vermedi. Site ayarlarından açabilirsin.", "The browser blocked notifications. Allow them in the site settings."));
      else { const s = (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })).toJSON(); if (await act(sb().from("push_subscriptions").upsert({ endpoint: s.endpoint, user_id: uid, p256dh: s.keys!.p256dh, auth: s.keys!.auth }), [], t("Bu cihazda bildirimler açıldı", "Notifications are on for this device"))) setHere(true); if (!on) await save(true); }
    } catch { toast.error(t("Bildirim servisine ulaşılamadı. Biraz sonra tekrar dene.", "Could not reach the push service. Try again shortly.")); }
    setBusy(false);
  }
  async function disable() { const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s) { await act(sb().from("push_subscriptions").delete().eq("endpoint", s.endpoint)); await s.unsubscribe(); } setHere(false); }
  return <><Toggle label={t("Anlık bildirim", "Push notifications")} hint={ok ? t("Açık olan bütün cihazlarına gönderilir.", "Sent to every device you turned on.") : t("Bu tarayıcı desteklemiyor. iPhone'da önce uygulamayı ana ekrana ekle.", "Not supported here. On iPhone, add the app to your home screen first.")} checked={on} onChange={(v) => void save(v)} />{ok && here !== null && <div className="pb-2"><Button size="sm" variant="outline" busy={busy} onClick={() => void (here ? disable() : enable())}><BellRing />{here ? t("Bu cihazda kapat", "Turn off on this device") : t("Bu cihazda aç", "Turn on for this device")}</Button></div>}</>;
}
function Install() {
  const { t } = useI18n(), [ev, setEv] = useState<InstallEvent | null>(null), [ios, setIos] = useState(false);
  useEffect(() => { const f = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); }; addEventListener("beforeinstallprompt", f); const h = setTimeout(() => setIos(/iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches), 0); return () => { removeEventListener("beforeinstallprompt", f); clearTimeout(h); }; }, []);
  if (!ev && !ios) return null;
  return <Panel className="flex flex-wrap items-center justify-between gap-3"><div><h2>{t("Telefonuna yükle", "Install the app")}</h2>{ios && <p className="mt-1 text-sm text-muted">{t("Safari'de Paylaş düğmesine, sonra Ana Ekrana Ekle'ye dokun.", "In Safari, tap Share, then Add to Home Screen.")}</p>}</div>{ev && <Button onClick={() => void ev.prompt().then(() => setEv(null))}><Download />{t("Yükle", "Install")}</Button>}</Panel>;
}
