"use client";
import { api } from "./data";
import { sb } from "./supabase/client";

const bytes = (s: string) => Uint8Array.from(atob((s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const standalone = () => typeof window !== "undefined" && (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);

const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
/** The service worker, registered here if it is not yet (it is what receives pushes). */
async function worker() {
  const have = await navigator.serviceWorker.getRegistration();
  if (!have) await navigator.serviceWorker.register("/sw.js");
  return within(navigator.serviceWorker.ready, 10_000);
}
/**
 * Subscribes this device and saves the subscription. Call it straight from a tap: the permission question comes first,
 * before anything is awaited, because iPhone and Safari only show it while the tap is still "fresh".
 */
export async function enablePush(uid: string): Promise<"on" | "denied" | "unavailable"> {
  if (!pushSupported()) return "unavailable";
  const asked = Notification.permission === "granted" ? Promise.resolve<NotificationPermission>("granted") : Notification.requestPermission();
  const [perm, r, { key }] = await Promise.all([asked, worker(), api<{ key: string | null }>("/api/notify")]);
  if (perm !== "granted") return "denied";
  if (!key) return "unavailable";
  const want = bytes(key);
  let s = await r.pushManager.getSubscription();
  // a subscription made with an older server key cannot receive our pushes; replace it
  const old = s?.options.applicationServerKey ? new Uint8Array(s.options.applicationServerKey) : null;
  if (s && old && (old.length !== want.length || old.some((b, i) => b !== want[i]))) { await s.unsubscribe(); s = null; }
  s ??= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  const j = s.toJSON(), { error } = await sb().from("push_subscriptions").upsert({ endpoint: j.endpoint!, user_id: uid, p256dh: j.keys!.p256dh, auth: j.keys!.auth });
  if (error) throw new Error(error.message);
  await sb().from("profiles").update({ notify_push: true }).eq("id", uid);
  return "on";
}
export async function hasPush() { return !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()); }
