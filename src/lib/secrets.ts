import "server-only";
import { adminClient } from "./supabase/server";

export const SECRET_KEYS = ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY", "OPENAI_API_KEY", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID"] as const;
export type SecretKey = (typeof SECRET_KEYS)[number];

/** Environment variables win; otherwise the value saved in Admin > API settings (service-role-only table). */
export async function getSecrets<K extends SecretKey>(...keys: K[]): Promise<Record<K, string | undefined>> {
  const out = Object.fromEntries(keys.map((k) => [k, process.env[k] || undefined])) as Record<K, string | undefined>;
  const missing = keys.filter((k) => !out[k]);
  if (missing.length) {
    const { data } = await adminClient().from("app_secrets").select("key,value").in("key", missing);
    for (const r of data ?? []) out[r.key as K] = r.value;
  }
  return out;
}
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await adminClient().from("app_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? fallback;
}
