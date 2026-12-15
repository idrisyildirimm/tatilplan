"use client";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, CloudOff, Ellipsis, Plus, SquarePlus, Zap, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { clearInstallOffer, installOffer, INSTALLED, onInstallOffer } from "@/lib/install";
import { standalone } from "@/lib/push";
import { Mark } from "./brand";
import { Button } from "./ui/button";

const LATER = "tc-install-later", WAIT = 14 * 864e5;
type Kind = "ios" | "android" | "inapp";
function platform(): Kind | null {
  const ua = navigator.userAgent, touch = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
  if (!touch) return null;
  if (/FBAN|FBAV|Instagram|Line\/|; wv\)|TikTok|Snapchat/i.test(ua)) return "inapp";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(ua) ? "android" : null;
}
const useOffer = () => useSyncExternalStore(onInstallOffer, installOffer, () => null);

/** Shown once on phones that use the site in the browser: adds TATİLPLANLA to the home screen in one tap where the browser allows it, and shows the two taps it takes on iPhone. */
export function InstallPrompt() {
  const { t } = useI18n(), offer = useOffer(), [kind, setKind] = useState<Kind | null>(null), [open, setOpen] = useState(false), [steps, setSteps] = useState(false);
  useEffect(() => {
    const k = platform();
    if (!k || standalone() || localStorage.getItem(INSTALLED) || Date.now() - Number(localStorage.getItem(LATER) ?? 0) < WAIT) return;
    let live = true;
    const show = () => { if (live && !standalone()) { setKind(k); setOpen(true); } };
    // Chrome on Android can tell whether the app is already installed on this phone
    const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
    const h = setTimeout(() => { if (nav.getInstalledRelatedApps) nav.getInstalledRelatedApps().then((l) => { if (l.length) localStorage.setItem(INSTALLED, "1"); else show(); }, show); else show(); }, 2500);
    return () => { live = false; clearTimeout(h); };
  }, []);
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === "Escape" && later(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  function later() { localStorage.setItem(LATER, String(Date.now())); setOpen(false); }
  function done() { localStorage.setItem(INSTALLED, "1"); setOpen(false); }
  async function add() {
    if (kind === "android" && offer) {
      await offer.prompt();
      const { outcome } = await offer.userChoice; clearInstallOffer();
      if (outcome === "accepted") { done(); toast.success(t("TATİLPLANLA ana ekranına eklendi", "TATİLPLANLA was added to your home screen")); } else later();
      return;
    }
    setSteps(true);
  }
  if (!kind || typeof document === "undefined") return null;
  const perks = [
    { icon: Zap, c: "#e8573f", text: t("Ana ekrandan tek dokunuşla, tam ekran açılır", "Opens full screen from your home screen") },
    { icon: CloudOff, c: "#0e8f9a", text: t("İnternet yokken program ve biletler elinin altında", "Programme and tickets work without signal") },
    { icon: BellRing, c: "#b81d65", text: t("Yeni plan ve ödeme bildirimleri telefonuna gelir", "Plan and payment alerts reach your phone") },
  ];
  const iosSteps = [
    { n: 1, body: <>{t("Tarayıcının alt çubuğundaki", "Tap the")} <ShareGlyph /> <b>{t("Paylaş", "Share")}</b> {t("simgesine dokun. Görmüyorsan önce", "button in the toolbar. If it is hidden, open the")} <Ellipsis aria-label={t("üç nokta", "three dots")} className="inline size-4 align-[-3px]" /> {t("menüsünü aç.", "menu first.")}</> },
    { n: 2, body: <>{t("Listeyi kaydırıp", "Scroll and choose")} <SquarePlus aria-hidden className="inline size-4 align-[-3px]" /> <b>{t("Ana Ekrana Ekle", "Add to Home Screen")}</b>{t("'yi seç.", ".")}</> },
    { n: 3, body: <>{t("Sağ üstteki", "Tap")} <b>{t("Ekle", "Add")}</b> {t("düğmesine dokun.", "in the top corner.")}</> },
  ];
  const androidSteps = [
    { n: 1, body: <>{t("Tarayıcının sağ üstündeki", "Open the browser menu")} <b>⋮</b> {t("menüsünü aç.", "at the top right.")}</> },
    { n: 2, body: <><b>{t("Ana ekrana ekle", "Add to home screen")}</b> {t("ya da", "or")} <b>{t("Uygulamayı yükle", "Install app")}</b>{t("'ye dokun.", ".")}</> },
    { n: 3, body: <>{t("Çıkan pencerede", "Confirm with")} <b>{t("Ekle", "Add")}</b>{t("'yi onayla.", ".")}</> },
  ];
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
          <motion.button aria-label={t("Kapat", "Close")} tabIndex={-1} onClick={later} className="absolute inset-0 bg-[#0b1629]/55 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.section role="dialog" aria-modal="true" aria-labelledby="install-title" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className="relative w-full max-w-md overflow-hidden rounded-t-[28px] bg-surface pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-20px_60px_-20px_rgb(11_22_41/.5)] sm:rounded-[28px]">
            {/* a strip of home screen, with this app taking its place in the row */}
            <div aria-hidden className="relative h-40 overflow-hidden bg-linear-to-br from-[#1d4e9e] via-[#0e6f9a] to-[#0e8f9a]">
              <div className="absolute -right-10 -top-16 size-48 rounded-full bg-[#f0b429]/35 blur-2xl" />
              <div className="absolute inset-x-0 bottom-0 h-14 bg-[radial-gradient(120%_100%_at_50%_100%,rgb(255_255_255/.18),transparent)]" />
              <div className="absolute inset-x-0 top-9 flex justify-center gap-4">
                {[0, 1].map((i) => <span key={i} className="size-14 rounded-[16px] bg-white/15 ring-1 ring-white/20" />)}
                <motion.span initial={{ y: -46, scale: 0.6, opacity: 0, rotate: -12 }} animate={{ y: 0, scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: 0.35, type: "spring", damping: 13, stiffness: 210 }}
                  className="relative grid size-14 place-items-center rounded-[16px] bg-white shadow-[0_10px_24px_-8px_rgb(0_0_0/.5)]">
                  <Mark className="size-10" />
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.75, type: "spring" }} className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-accent text-accent-fg ring-2 ring-white"><Plus className="size-3.5" strokeWidth={3} /></motion.span>
                </motion.span>
                {[0].map((i) => <span key={i} className="size-14 rounded-[16px] bg-white/15 ring-1 ring-white/20" />)}
              </div>
              <p className="absolute inset-x-0 top-[6.6rem] text-center text-[11px] font-semibold tracking-wide text-white/90">TATİLPLANLA</p>
            </div>
            <button onClick={later} aria-label={t("Kapat", "Close")} className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-black/20 text-white backdrop-blur transition hover:bg-black/35 focus-visible:outline-2 focus-visible:outline-white"><X className="size-5" /></button>

            <div className="px-6 pt-5">
              <h2 id="install-title" className="text-[22px] leading-tight">{kind === "inapp" ? t("Tarayıcıda aç, ana ekrana ekle", "Open in your browser to install") : t("Uygulamayı ana ekranına ekle", "Add the app to your home screen")}</h2>
              {kind === "inapp" ? (
                <p className="mt-2 text-[15px] text-muted">{t("Bu uygulamanın içindeki tarayıcı ana ekrana ekleyemiyor. Sağ üstteki menüden “Tarayıcıda aç”ı seç, sonra bu pencere yeniden çıkacak.", "This in-app browser cannot install apps. Choose “Open in browser” from its menu and this window will come back.")}</p>
              ) : !steps ? (
                <ul className="mt-4 grid gap-3">{perks.map((p) => <li key={p.text} className="flex items-center gap-3 text-[15px]"><span className="sticker size-9 shrink-0" style={{ background: p.c, ["--c" as string]: p.c }}><p.icon className="size-[18px]" /></span>{p.text}</li>)}</ul>
              ) : (
                <ol className="mt-4 grid gap-3">{(kind === "ios" ? iosSteps : androidSteps).map((s) => <li key={s.n} className="flex gap-3 text-[15px] leading-snug"><span className="num grid size-7 shrink-0 place-items-center rounded-full bg-primary/12 text-sm font-bold text-primary">{s.n}</span><span className="pt-0.5">{s.body}</span></li>)}</ol>
              )}
              <div className="mt-6 grid gap-2">
                {kind === "inapp" ? <Button size="lg" onClick={later}>{t("Anladım", "Got it")}</Button>
                  : !steps ? <Button size="lg" className="sheen relative" onClick={() => void add()}><SquarePlus />{t("Ana ekrana ekle", "Add to home screen")}</Button>
                  : <Button size="lg" onClick={done}>{t("Ekledim", "Done, it's added")}</Button>}
                <Button size="lg" variant="ghost" onClick={later}>{t("Şimdi değil", "Not now")}</Button>
              </div>
            </div>
            {steps && kind === "ios" && <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1, y: [0, 6, 0] }} transition={{ y: { repeat: Infinity, duration: 1.4 } }} className="pointer-events-none mx-auto mt-2 w-fit text-primary"><ShareGlyph big /></motion.div>}
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
function ShareGlyph({ big }: { big?: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden className={big ? "size-7" : "inline size-4 align-[-3px]"} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M8 7l4-4 4 4" /><path d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" /></svg>;
}
