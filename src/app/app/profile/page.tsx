"use client";
import { CalendarPlus, Camera, ChevronRight, Copy, Download, KeyRound, LogOut, RefreshCw, Shield, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EntityForm } from "@/components/entity-form";
import { LocaleSwitch, ThemeSwitch } from "@/components/switches";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { Avatar, Loading, Panel, Toggle } from "@/components/ui/misc";
import { act, explain } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/me";
import { CURRENCIES } from "@/lib/money";
import { enablePush } from "@/lib/push";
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
      <CalendarFeed />
      <Install />
      <Panel><h2 className="mb-3">{t("Hesap", "Account")}</h2><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/reset-password"><KeyRound />{t("Şifreyi değiştir", "Change password")}</Link></Button><Button variant="outline" onClick={() => void signOut()}><LogOut />{t("Çıkış yap", "Sign out")}</Button><Button variant="ghost" className="text-bad" onClick={remove}><Trash2 />{t("Hesabımı sil", "Delete my account")}</Button></div><span lang={l} /></Panel>
    </div>
  );
}
function Push({ on, save, uid }: { on: boolean; save: (v: boolean) => Promise<boolean>; uid: string }) {
  const { t } = useI18n(), [here, setHere] = useState<boolean | null>(null), [busy, setBusy] = useState(false), ok = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
  useEffect(() => { if (ok) void navigator.serviceWorker.getRegistration().then(async (r) => setHere(!!(await r?.pushManager.getSubscription()))); }, [ok]);
  async function enable() {
    setBusy(true);
    try {
      const r = await enablePush(uid);
      if (r === "unavailable") toast.info(t("Anlık bildirim bu kurulumda henüz açık değil.", "Push is not available in this installation yet."));
      else if (r === "denied") toast.error(t("Bildirim izni verilmedi. iPhone'da Ayarlar > Bildirimler > TATİLPLANLA bölümünden, bilgisayarda site ayarlarından açabilirsin.", "Permission was not given. On iPhone allow it in Settings > Notifications > TATİLPLANLA, on a computer in the site settings."));
      else { setHere(true); toast.success(t("Bu cihazda bildirimler açıldı", "Notifications are on for this device")); if (!on) await save(true); }
    } catch { toast.error(t("Bildirim servisine ulaşılamadı. Biraz sonra tekrar dene.", "Could not reach the push service. Try again shortly.")); }
    setBusy(false);
  }
  async function disable() { const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s) { await act(sb().from("push_subscriptions").delete().eq("endpoint", s.endpoint)); await s.unsubscribe(); } setHere(false); }
  // where push works, the switch is simply "notifications on this device": turning it on asks for permission and subscribes
  if (!ok) return <Toggle label={t("Anlık bildirim", "Push notifications")} hint={t("Bu tarayıcı desteklemiyor. iPhone'da önce uygulamayı ana ekrana ekle, sonra buradan aç.", "Not supported here. On iPhone, add the app to your home screen first, then turn it on here.")} checked={on} onChange={(v) => void save(v)} />;
  return <Toggle label={t("Anlık bildirim", "Push notifications")} hint={busy ? t("Açılıyor…", "Turning on…") : here ? t("Bu cihazda açık. Açtığın her cihaza gönderilir.", "On for this device. Sent to every device you turn on.") : t("Bu cihaza bildirim gelmesi için aç.", "Turn on to get notifications on this device.")} checked={!!here && on} disabled={busy || here === null} onChange={(v) => void (v ? enable() : disable())} />;
}
function Install() {
  const { t } = useI18n(), [ev, setEv] = useState<InstallEvent | null>(null), [ios, setIos] = useState(false);
  useEffect(() => { const f = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); }; addEventListener("beforeinstallprompt", f); const h = setTimeout(() => setIos(/iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches), 0); return () => { removeEventListener("beforeinstallprompt", f); clearTimeout(h); }; }, []);
  if (!ev && !ios) return null;
  return <Panel className="flex flex-wrap items-center justify-between gap-3"><div><h2>{t("Telefonuna yükle", "Install the app")}</h2>{ios && <p className="mt-1 text-sm text-muted">{t("Safari'de Paylaş düğmesine, sonra Ana Ekrana Ekle'ye dokun.", "In Safari, tap Share, then Add to Home Screen.")}</p>}</div>{ev && <Button onClick={() => void ev.prompt().then(() => setEv(null))}><Download />{t("Yükle", "Install")}</Button>}</Panel>;
}

/** A private calendar address: the phone's calendar follows every trip and keeps it up to date. */
function CalendarFeed() {
  const { t } = useI18n(), { uid } = useMe(), confirm = useConfirm(), [token, setToken] = useState<string | null | undefined>(undefined), [busy, setBusy] = useState(false);
  useEffect(() => { void sb().from("calendar_feeds").select("token").eq("user_id", uid).maybeSingle().then(({ data }) => setToken(data?.token ?? null)); }, [uid]);
  async function make(renew = false) {
    setBusy(true);
    if (renew) await sb().from("calendar_feeds").delete().eq("user_id", uid);
    const { data, error } = await sb().from("calendar_feeds").insert({ user_id: uid }).select("token").single();
    setBusy(false);
    if (error) { toast.error(explain(error.message)); return; }
    setToken(data.token); if (renew) toast.success(t("Yeni adres hazır. Eski adres artık çalışmıyor.", "New address ready. The old one no longer works."));
  }
  const https = token ? `${location.origin}/api/calendar/${token}.ics` : "", webcal = https.replace(/^https?:/, "webcal:");
  return (
    <Panel>
      <h2 className="mb-1 flex items-center gap-2"><CalendarPlus className="size-5 text-primary" />{t("Takvime abone ol", "Subscribe in your calendar")}</h2>
      <p className="mb-3 text-sm text-muted">{t("Bütün tatillerin, programın, otel girişleri ve yolculuklar telefonunun takviminde görünür. Programda bir şey değişince takvim de kendiliğinden güncellenir (takvim uygulaması birkaç saatte bir yeniler).", "All your trips, plans, check-ins and journeys show up in your phone's calendar and update by themselves when the plan changes (calendar apps refresh every few hours).")}</p>
      {token === undefined ? null : !token ? <Button busy={busy} onClick={() => void make()}><CalendarPlus />{t("Takvim adresimi oluştur", "Create my calendar address")}</Button> : <>
        <div className="flex flex-wrap gap-2">
          <Button asChild><a href={webcal}><CalendarPlus />{t("iPhone ve Mac takvimine ekle", "Add to iPhone and Mac Calendar")}</a></Button>
          <Button asChild variant="outline"><a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer">{t("Google Takvim'e ekle", "Add to Google Calendar")}</a></Button>
          <Button variant="outline" onClick={() => void navigator.clipboard.writeText(https).then(() => toast.success(t("Adres kopyalandı", "Address copied")))}><Copy />{t("Adresi kopyala", "Copy address")}</Button>
          <Button variant="ghost" busy={busy} onClick={async () => { if (await confirm({ title: t("Adres yenilensin mi?", "Renew the address?"), body: t("Eski adresle abone olunan takvimler artık güncellenmez. Yeni adresle yeniden abone olman gerekir.", "Calendars subscribed with the old address stop updating. You will need to subscribe again."), action: t("Yenile", "Renew") })) void make(true); }}><RefreshCw />{t("Adresi yenile", "Renew address")}</Button>
        </div>
        <p className="mt-2 text-[13px] text-muted">{t("Bu adres sana özel. Paylaşırsan, onu bilen herkes tatil programını görebilir; öyle olursa adresi yenile.", "This address is private. Anyone who has it can see your trip plans; renew it if it gets out.")}</p>
      </>}
    </Panel>
  );
}
