"use client";
/** Keeps the browser's install offer (Chrome, Edge, Samsung Internet on Android) from the moment the page loads, so a later tap can use it. */
export type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let offer: InstallEvent | null = null;
const subs = new Set<() => void>();
export const INSTALLED = "tc-installed";
if (typeof window !== "undefined") {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as InstallEvent; subs.forEach((f) => f()); });
  addEventListener("appinstalled", () => { offer = null; try { localStorage.setItem(INSTALLED, "1"); } catch { /* private mode */ } subs.forEach((f) => f()); });
}
export const installOffer = () => offer;
export const onInstallOffer = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const clearInstallOffer = () => { offer = null; subs.forEach((f) => f()); };
