"use client";
import { Bell, CalendarPlus, Camera, ChevronRight, Copy, Download, KeyRound, LogOut, Palette, RefreshCw, Shield, Smartphone, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { EntityForm } from "@/components/entity-form";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/dialog";
import { Avatar, Loading, Panel, PanelHead, Segmented, Toggle } from "@/components/ui/misc";
import { act, explain } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { fmt, phase } from "@/lib/dates";
import { useGroups, useMe, useTrips } from "@/lib/me";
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
  const trips = useTrips().rows, groups = useGroups().rows, ahead = trips.filter((x) => phase(x) !== "past").length, done = trips.length - ahead;
  if (!p) return <Loading />;
  const stats = [{ n: groups.length, l: t("grup", "groups") }, { n: ahead, l: t("yaklaşan tatil", "upcoming") }, { n: done, l: t("tamamlanan", "completed") }];
  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      {/* who you are, at a glance */}
      <section className="relative overflow-hidden rounded-photo bg-[#0b1d3d] p-5 text-white shadow-[0_24px_50px_-24px_rgb(11_22_41/.6)] sm:p-8">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <i className="aurora absolute -left-1/4 -top-1/2 h-[110%] w-[70%] rounded-full bg-[#0e8f9a]/50 blur-3xl" />
          <i className="aurora aurora-2 absolute -right-1/4 -top-1/3 h-[100%] w-[60%] rounded-full bg-[#b81d65]/40 blur-3xl" />
          <i className="aurora aurora-3 absolute -bottom-1/2 left-1/3 h-[90%] w-[50%] rounded-full bg-[#f0b429]/30 blur-3xl" />
        </div>
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <label className="relative w-fit shrink-0 cursor-pointer rounded-full focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-white">
            <span className="block rounded-full ring-4 ring-white/25"><Avatar name={p.full_name || email} src={p.avatar_url} className="size-24 bg-white text-3xl text-[#1d4e9e] sm:size-28" /></span>
            <span className="absolute bottom-0 right-0 grid size-10 place-items-center rounded-full border-2 border-[#0b1d3d] bg-white text-[#0b1d3d] shadow-lg transition-transform hover:scale-105"><Camera aria-hidden className="size-4.5" /></span>
            <input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp" aria-label={t("Profil fotoğrafını değiştir", "Change profile photo")} className="sr-only" onChange={(e) => void avatar(e.target.files?.[0])} />
          </label>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[30px] leading-tight sm:text-4xl">{p.full_name || t("Profilin", "Your profile")}</h1>
            <p className="mt-1 truncate opacity-90">{email}</p>
            {p.created_at && <p className="mt-0.5 text-sm opacity-75">{t(`${fmt(p.created_at, "MMMM yyyy", l)} tarihinden beri üye`, `Member since ${fmt(p.created_at, "MMMM yyyy", l)}`)}</p>}
          </div>
          <dl className="grid grid-cols-3 gap-2 sm:w-80">
            {stats.map((x) => <div key={x.l} className="rounded-2xl bg-white/12 px-3 py-2.5 text-center backdrop-blur-md"><dt className="sr-only">{x.l}</dt><dd><span className="num block font-display text-2xl font-bold leading-none">{x.n}</span><span className="mt-1 block text-[12px] leading-tight opacity-90">{x.l}</span></dd></div>)}
          </dl>
        </div>
      </section>

      {p.is_platform_admin && <Link href="/app/admin" className="flex min-h-16 items-center gap-4 rounded-panel border bg-surface p-4 transition-colors hover:bg-raised"><span aria-hidden className="sticker size-11 shrink-0" style={{ background: "#b81d65", ["--c" as string]: "#b81d65" }}><Shield className="size-5" /></span><span className="flex-1"><b className="block">{t("Yönetim paneli", "Admin panel")}</b><span className="text-sm text-muted">{t("Kullanıcılar, istatistikler ve servis anahtarları", "Users, statistics and service keys")}</span></span><ChevronRight aria-hidden className="size-5 text-muted" /></Link>}

      <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Panel>
          <PanelHead icon={UserRound} color="#1d4e9e" title={t("Kişisel bilgiler", "Personal details")} sub={t("Grup arkadaşların adını, telefonunu ve tercihlerini görür.", "Your group sees your name, phone and preferences.")} />
          <EntityForm key={p.id} initial={{ ...p }} submit={t("Değişiklikleri kaydet", "Save changes")} fields={[{ name: "full_name", label: t("Ad soyad", "Full name"), type: "text", required: true, max: 120 }, { name: "phone", label: t("Telefon", "Phone"), type: "tel", max: 40, half: true, placeholder: "+90" }, { name: "birth_date", label: t("Doğum tarihi", "Date of birth"), type: "date", half: true }, { name: "default_currency", label: t("Varsayılan para birimi", "Default currency"), type: "select", options: CURRENCIES.map((c) => ({ value: c, label: c })) }, { name: "preferences", label: t("Tatil tercihlerin", "Travel preferences"), type: "textarea", max: 1000, placeholder: t("Vejetaryenim, erken kalkmayı sevmem, müze severim", "Vegetarian, not an early riser, loves museums"), hint: t("Asistan önerilerinde de kullanılır.", "Also used for assistant suggestions.") }, { name: "emergency_name", label: t("Acil durumda aranacak kişi", "Emergency contact"), type: "text", half: true }, { name: "emergency_phone", label: t("Telefonu", "Their phone"), type: "tel", half: true }]} onSubmit={async (v) => { await save(v as Partial<Profile>); }} />
        </Panel>
        <div className="grid gap-6">
          <Panel id="bildirimler">
            <PanelHead icon={Bell} color="#b81d65" title={t("Bildirimler", "Notifications")} sub={t("Oylama, ödeme ve program değişikliklerini nereden duyacağını seç.", "Choose where you hear about votes, payments and plan changes.")} />
            <div className="divide-y">
              <Toggle label={t("E-posta", "Email")} hint={email} checked={p.notify_email} onChange={(v) => void save({ notify_email: v }, false)} />
              <Push on={p.notify_push} save={(v) => save({ notify_push: v }, false)} uid={uid} />
              <Toggle label="WhatsApp" hint={p.phone ? t("Site yöneticisi WhatsApp'ı bağladığında çalışır.", "Works once the site admin connects WhatsApp.") : t("Önce telefon numaranı kaydet.", "Save your phone number first.")} disabled={!p.phone} checked={p.notify_whatsapp} onChange={(v) => void save({ notify_whatsapp: v }, false)} />
            </div>
          </Panel>
          <Look save={(x) => void save({ locale: x }, false)} />
          <Install />
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
        <CalendarFeed />
        <Panel>
          <PanelHead icon={KeyRound} color="#0e8f9a" title={t("Hesap", "Account")} />
          <ul className="-mx-2 grid">
            <li><Link href="/reset-password" className="flex min-h-12 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-raised"><KeyRound aria-hidden className="size-5 text-muted" /><span className="flex-1 font-medium">{t("Şifreyi değiştir", "Change password")}</span><ChevronRight aria-hidden className="size-4 text-muted" /></Link></li>
            <li><button type="button" onClick={() => void signOut()} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-raised"><LogOut aria-hidden className="size-5 text-muted" /><span className="flex-1 font-medium">{t("Çıkış yap", "Sign out")}</span></button></li>
            <li className="mt-2 border-t pt-2"><button type="button" onClick={remove} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-bad transition-colors hover:bg-bad/8"><Trash2 aria-hidden className="size-5" /><span className="flex-1"><span className="block font-medium">{t("Hesabımı sil", "Delete my account")}</span><span className="block text-[13px]">{t("Geri alınamaz, onay sorulur.", "Cannot be undone, you will be asked to confirm.")}</span></span></button></li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
/** Language and theme as plain two-way choices, so the current setting is always visible. */
function Look({ save }: { save: (l: "tr" | "en") => void }) {
  const { t, l, setLocale } = useI18n(), { theme, setTheme } = useTheme(), [ready, setReady] = useState(false);
  useEffect(() => { const h = setTimeout(() => setReady(true), 0); return () => clearTimeout(h); }, []);
  return (
    <Panel>
      <PanelHead icon={Palette} color="#d9772f" title={t("Dil ve görünüm", "Language and appearance")} />
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{t("Dil", "Language")}</span><Segmented label={t("Dil", "Language")} value={l} onChange={(x) => { setLocale(x); save(x); }} items={[{ value: "tr", label: "Türkçe" }, { value: "en", label: "English" }]} /></div>
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{t("Tema", "Theme")}</span>{ready && <Segmented label={t("Tema", "Theme")} value={(theme ?? "system") as "light" | "dark" | "system"} onChange={setTheme} items={[{ value: "light", label: t("Açık", "Light") }, { value: "dark", label: t("Koyu", "Dark") }, { value: "system", label: t("Cihaz", "Device") }]} />}</div>
      </div>
    </Panel>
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
  return <Panel><PanelHead icon={Smartphone} color="#1d4e9e" title={t("Telefonuna yükle", "Install the app")} sub={ios ? t("Safari'de Paylaş düğmesine, sonra Ana Ekrana Ekle'ye dokun.", "In Safari, tap Share, then Add to Home Screen.") : t("Uygulama gibi açılır, internet zayıfken de çalışır.", "Opens like an app and keeps working on a weak connection.")}>{ev && <Button onClick={() => void ev.prompt().then(() => setEv(null))}><Download />{t("Yükle", "Install")}</Button>}</PanelHead></Panel>;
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
      <PanelHead icon={CalendarPlus} color="#0e8f9a" title={t("Takvime abone ol", "Subscribe in your calendar")} />
      <p className="mb-4 text-[15px] text-muted">{t("Bütün tatillerin, programın, otel girişleri ve yolculuklar telefonunun takviminde görünür. Programda bir şey değişince takvim de kendiliğinden güncellenir (takvim uygulaması birkaç saatte bir yeniler).", "All your trips, plans, check-ins and journeys show up in your phone's calendar and update by themselves when the plan changes (calendar apps refresh every few hours).")}</p>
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
