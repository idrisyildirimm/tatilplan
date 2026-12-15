"use client";
import { api } from "./data";
import { sb } from "./supabase/client";

const bytes = (s: string) => Uint8Array.from(atob((s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const standalone = () => typeof window !== "undefined" && (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);

/** Subscribes this device and saves the subscription. Asks for permission first, so call it from a tap. */
export async function enablePush(uid: string): Promise<"on" | "denied" | "unavailable"> {
  const r = await navigator.serviceWorker.ready, { key } = await api<{ key: string | null }>("/api/notify");
  if (!key) return "unavailable";
  if (Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") return "denied";
  const s = (await r.pushManager.getSubscription()) ?? (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
  const j = s.toJSON(), { error } = await sb().from("push_subscriptions").upsert({ endpoint: j.endpoint!, user_id: uid, p256dh: j.keys!.p256dh, auth: j.keys!.auth });
  if (error) throw new Error(error.message);
  await sb().from("profiles").update({ notify_push: true }).eq("id", uid);
  return "on";
}
export async function hasPush() { return !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()); }
