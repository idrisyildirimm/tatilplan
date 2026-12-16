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
    { icon: Zap, c: "#e8573f", text: "fast", short: t("Tek dokunuşla tam ekran", "Full screen in one tap") },
    { icon: CloudOff, c: "#0e8f9a", text: "offline", short: t("İnternetsiz program ve biletler", "Plans and tickets offline") },
    { icon: BellRing, c: "#b81d65", text: "push", short: t("Anında bildirimler", "Instant alerts") },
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
            <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line sm:hidden" />
            {/* a phone's home screen, where this app drops into the empty slot */}
            <div aria-hidden className="relative mx-4 mt-3 h-[188px] overflow-hidden rounded-[24px] bg-[linear-gradient(180deg,#bfe3f5_0%,#e9f6fb_46%,#7fd0d6_47%,#1c8fa0_100%)] dark:bg-[linear-gradient(180deg,#123a6b_0%,#1d4e9e_46%,#0e6f9a_47%,#0b3b52_100%)]">
              <div className="absolute left-1/2 top-[38%] size-28 -translate-x-1/2 rounded-full bg-[#f0b429] opacity-80 blur-[2px] dark:opacity-40" />
              <div className="absolute inset-x-0 top-[46%] h-px bg-white/60" />
              {[18, 34, 52].map((y, i) => <div key={y} className="absolute h-[2px] rounded-full bg-white/45" style={{ top: `${y + 50}%`, left: `${12 + i * 9}%`, width: `${30 - i * 6}%` }} />)}
              <motion.div initial={{ y: 40 }} animate={{ y: 0 }} transition={{ type: "spring", damping: 22, stiffness: 180 }}
                className="absolute bottom-[-18px] left-1/2 h-[170px] w-[214px] -translate-x-1/2 rounded-[30px] border-[5px] border-[#0b1629] bg-[linear-gradient(160deg,#1d4e9e,#0e8f9a)] p-3 shadow-[0_18px_40px_-12px_rgb(11_22_41/.55)]">
                <div className="absolute left-1/2 top-1.5 h-[14px] w-[64px] -translate-x-1/2 rounded-full bg-[#0b1629]" />
                <div className="mb-3 flex justify-between px-1.5 text-[9px] font-semibold text-white/90"><span>9:41</span><span className="flex gap-0.5"><i className="h-2 w-1 rounded-sm bg-white/90" /><i className="h-2 w-1 rounded-sm bg-white/90" /><i className="h-2 w-3.5 rounded-sm bg-white/90" /></span></div>
                <div className="grid grid-cols-4 gap-x-2.5 gap-y-2">
                  {["#f6a6c4", "#ffd27a", "#9ad7c0", "#a9c4f5", "#f3b199", "#c9b6f2", "", "#ffe2a8"].map((c, i) => c ? (
                    <span key={i} className="grid justify-items-center gap-1"><i className="block size-[38px] rounded-[11px] opacity-90 shadow-[inset_0_1px_0_rgb(255_255_255/.5)]" style={{ background: c }} /><i className="block h-[3px] w-7 rounded-full bg-white/40" /></span>
                  ) : (
                    <span key={i} className="relative grid justify-items-center gap-1">
                      <motion.span initial={{ y: -70, scale: 1.7, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ delay: 0.45, type: "spring", damping: 12, stiffness: 190 }}
                        className="relative grid size-[38px] place-items-center rounded-[11px] bg-white shadow-[0_8px_18px_-6px_rgb(0_0_0/.55)] ring-2 ring-white/70">
                        <Mark className="size-7" />
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.95, type: "spring", stiffness: 400 }} className="absolute -right-2 -top-2 grid size-[18px] place-items-center rounded-full bg-accent text-accent-fg ring-2 ring-white"><Plus className="size-3" strokeWidth={3.5} /></motion.span>
                      </motion.span>
                      <motion.i initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="text-[7.5px] font-bold not-italic tracking-wide text-white">TATİLPLANLA</motion.i>
                      <motion.span initial={{ scale: 0.6, opacity: 0.8 }} animate={{ scale: 2.2, opacity: 0 }} transition={{ delay: 0.8, duration: 1.1, repeat: Infinity, repeatDelay: 1.6 }} className="pointer-events-none absolute top-0 size-[38px] rounded-[11px] ring-2 ring-white" />
                    </span>
                  ))}
                </div>
              </motion.div>
            </div>
            <button onClick={later} aria-label={t("Kapat", "Close")} className="absolute right-6 top-7 grid size-9 place-items-center rounded-full bg-white/80 text-ink shadow-sm backdrop-blur transition hover:bg-white focus-visible:outline-2 focus-visible:outline-primary dark:bg-black/40 dark:text-white sm:top-5"><X className="size-[18px]" /></button>

            <div className="px-6 pt-5 text-center">
              <h2 id="install-title" className="text-balance text-[23px] leading-tight">{kind === "inapp" ? t("Tarayıcıda aç, ana ekrana ekle", "Open in your browser to install") : t("Uygulamayı ana ekranına ekle", "Add the app to your home screen")}</h2>
              {kind === "inapp" ? (
                <p className="mt-2 text-[15px] text-muted">{t("Bu uygulamanın içindeki tarayıcı ana ekrana ekleyemiyor. Sağ üstteki menüden “Tarayıcıda aç”ı seç, sonra bu pencere yeniden çıkacak.", "This in-app browser cannot install apps. Choose “Open in browser” from its menu and this window will come back.")}</p>
              ) : !steps ? (
                <><p className="mx-auto mt-1.5 max-w-xs text-[15px] text-muted">{t("Bir uygulama gibi açılsın, tatil boyunca hep elinin altında olsun.", "Open it like an app, right at hand for the whole trip.")}</p>
                <ul className="mt-5 grid grid-cols-3 gap-2 text-left">{perks.map((p) => <li key={p.text} className="flex flex-col items-center gap-2 rounded-2xl bg-raised/70 px-2 py-3 text-center text-[12.5px] leading-snug"><span className="sticker size-9 shrink-0" style={{ background: p.c, ["--c" as string]: p.c }}><p.icon className="size-[18px]" /></span>{p.short}</li>)}</ul></>
              ) : (
                <ol className="mt-4 grid gap-3 text-left">{(kind === "ios" ? iosSteps : androidSteps).map((s) => <li key={s.n} className="flex gap-3 text-[15px] leading-snug"><span className="num grid size-7 shrink-0 place-items-center rounded-full bg-primary/12 text-sm font-bold text-primary">{s.n}</span><span className="pt-0.5">{s.body}</span></li>)}</ol>
              )}
              <div className="mt-6 grid gap-2">
                {kind === "inapp" ? <Button size="lg" onClick={later}>{t("Anladım", "Got it")}</Button>
                  : !steps ? <Button size="lg" variant="accent" className="sheen relative h-13 text-[16px]" onClick={() => void add()}><SquarePlus />{t("Ana ekrana ekle", "Add to home screen")}</Button>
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
