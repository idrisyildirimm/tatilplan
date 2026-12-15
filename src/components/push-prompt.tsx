"use client";
import { BellRing, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/me";
import { enablePush, hasPush, pushSupported, standalone } from "@/lib/push";
import { Button } from "./ui/button";

const ASKED = "tc-push-asked";
/**
 * In the installed app, offers push notifications once. Where permission was already given, quietly makes sure
 * this device is subscribed, so a phone keeps receiving notifications after the server's keys change.
 */
export function PushPrompt() {
  const { t } = useI18n(), { uid, profile } = useMe(), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false);
  const wanted = profile?.notify_push !== false;
  useEffect(() => {
    if (!pushSupported() || !wanted) return;
    if (Notification.permission === "granted") { void hasPush().then((on) => { if (!on) void enablePush(uid).catch(() => {}); }); return; }
    const h = setTimeout(() => setAsk(Notification.permission === "default" && standalone() && !localStorage.getItem(ASKED)), 1500);
    return () => clearTimeout(h);
  }, [uid, wanted]);
  if (!ask) return null;
  const close = () => { localStorage.setItem(ASKED, "1"); setAsk(false); };
  async function turnOn() {
    setBusy(true);
    try {
      const r = await enablePush(uid);
      if (r === "on") toast.success(t("Bildirimler açıldı", "Notifications are on"));
      else if (r === "denied") toast.error(t("İzin verilmedi. Telefon ayarlarından TATİLPLANLA bildirimlerini açabilirsin.", "Permission was not given. You can allow it in your phone settings."));
      else toast.info(t("Anlık bildirim şu an kullanılamıyor.", "Push notifications are not available right now."));
    } catch { toast.error(t("Bildirim servisine ulaşılamadı. Profil sayfasından tekrar deneyebilirsin.", "Could not reach the push service. Try again from your profile.")); }
    setBusy(false); close();
  }
  return (
    <section aria-label={t("Bildirimler", "Notifications")} className="mb-5 flex items-start gap-3 rounded-panel border border-primary/40 bg-primary/10 p-4">
      <BellRing aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1"><p className="font-semibold">{t("Haberler telefonuna gelsin", "Get updates on your phone")}</p><p className="mt-0.5 text-sm text-muted">{t("Gruba eklenme, yeni duyuru, ödeme ve program değişikliklerini anında bildirelim.", "We will tell you right away about group changes, announcements, payments and plan updates.")}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" busy={busy} onClick={() => void turnOn()}>{t("Bildirimleri aç", "Turn on notifications")}</Button><Button size="sm" variant="ghost" onClick={close}>{t("Şimdi değil", "Not now")}</Button></div></div>
      <button type="button" onClick={close} className="rounded-control p-1 text-muted hover:bg-raised"><X className="size-4" /><span className="sr-only">{t("Kapat", "Close")}</span></button>
    </section>
  );
}
