import { siteOrigin } from "./origin";
import "server-only";
import nodemailer from "nodemailer";
import * as webpush from "web-push";
import { adminClient } from "./supabase/server";
import { notificationText } from "./labels";
import { getSecrets, getSetting } from "./secrets";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
interface Msg { title: string; body: string; url: string; locale: "tr" | "en" }
interface Person { id: string; email?: string; phone: string | null; subs: { endpoint: string; p256dh: string; auth: string }[] }
interface Channel { name: "email" | "push" | "whatsapp"; wants: (p: Record<string, unknown>) => boolean; send: (to: Person, m: Msg) => Promise<void> }

/** Builds the channels that are configured right now. To add one, implement `Channel` here. */
async function channels(): Promise<Channel[]> {
  const s = await getSecrets("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID");
  const list: Channel[] = [];
  if (s.VAPID_PUBLIC_KEY && s.VAPID_PRIVATE_KEY && (await getSetting("push_enabled", true))) {
    webpush.setVapidDetails(s.VAPID_SUBJECT || "mailto:admin@example.com", s.VAPID_PUBLIC_KEY, s.VAPID_PRIVATE_KEY);
    list.push({ name: "push", wants: (p) => p.notify_push === true, send: async (to, m) => {
      await Promise.all(to.subs.map(async (x) => { try { await webpush.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, JSON.stringify({ title: m.title, body: m.body, url: m.url }), { TTL: 86400, timeout: 8000, urgency: "high" }); }
      catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) await adminClient().from("push_subscriptions").delete().eq("endpoint", x.endpoint); else throw e; } }));
    } });
  }
  if (s.SMTP_HOST && s.SMTP_FROM && (await getSetting("email_enabled", true))) {
    const port = Number(s.SMTP_PORT ?? 587);
    const mail = nodemailer.createTransport({ host: s.SMTP_HOST, port, secure: port === 465, auth: s.SMTP_USER ? { user: s.SMTP_USER, pass: s.SMTP_PASS } : undefined, connectionTimeout: 8000 });
    list.push({ name: "email", wants: (p) => p.notify_email === true, send: async (to, m) => {
      if (!to.email) return;
      const open = m.locale === "tr" ? "TATİLPLANLA'da aç" : "Open in TATİLPLANLA";
      await mail.sendMail({ from: s.SMTP_FROM, to: to.email, subject: m.title, text: `${m.body}\n\n${m.url}`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;color:#12213a"><p style="font-weight:700;color:#1d4e9e;font-size:18px">TATİLPLANLA</p><h1 style="font-size:22px;margin:16px 0 8px">${esc(m.title)}</h1><p style="font-size:16px;line-height:1.5">${esc(m.body)}</p><a href="${esc(m.url)}" style="display:inline-block;margin-top:12px;background:#1d4e9e;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${open}</a></div>` });
    } });
  }
  // WhatsApp Cloud API. Business-initiated messages need an approved template with two body variables (title, text).
  if (s.WHATSAPP_TOKEN && s.WHATSAPP_PHONE_ID && (await getSetting("whatsapp_enabled", false))) {
    list.push({ name: "whatsapp", wants: (p) => p.notify_whatsapp === true, send: async (to, m) => {
      const phone = to.phone?.replace(/\D/g, "");
      if (!phone) return;
      const r = await fetch(`https://graph.facebook.com/v23.0/${s.WHATSAPP_PHONE_ID}/messages`, { method: "POST", signal: AbortSignal.timeout(8000), headers: { Authorization: `Bearer ${s.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "template", template: { name: "tatilplanla_notification", language: { code: m.locale }, components: [{ type: "body", parameters: [{ type: "text", text: m.title }, { type: "text", text: `${m.body} ${m.url}` }] }] } }) });
      if (!r.ok) throw new Error(`WhatsApp ${r.status}`);
    } });
  }
  return list;
}

/** Sends every notification that has not left the app yet. Rows are claimed first, so parallel runs never send twice. */
export async function dispatchNotifications() {
  const db = adminClient(), site = siteOrigin();
  const { data: rows, error } = await db.from("notifications").update({ dispatched_at: new Date().toISOString() }).is("dispatched_at", null).gte("created_at", new Date(Date.now() - 2 * 86400_000).toISOString()).select("*");
  if (error) throw new Error(error.message);
  if (!rows?.length) return { notifications: 0, sent: 0, failed: 0 };
  const list = await channels(), ids = [...new Set(rows.map((r) => r.user_id))];
  const [{ data: profiles }, { data: subs }] = await Promise.all([db.from("profiles").select("*").in("id", ids), db.from("push_subscriptions").select("*").in("user_id", ids)]);
  const log: { notification_id: string; channel: string; status: string; error?: string }[] = [];
  // people in parallel, so one slow channel or device does not hold up everyone else
  await Promise.all(ids.map(async (id) => {
    const p = profiles?.find((x) => x.id === id);
    if (!p || p.is_suspended) return;
    const email = (await db.auth.admin.getUserById(id)).data.user?.email;
    const to: Person = { id, email, phone: p.phone, subs: (subs ?? []).filter((x) => x.user_id === id) };
    for (const n of rows.filter((r) => r.user_id === id)) await Promise.all(list.filter((c) => c.wants(p) && (c.name !== "push" || to.subs.length)).map(async (ch) => {
      const text = notificationText(n, p.locale);
      try { await ch.send(to, { ...text, url: site + (n.link ?? "/app/notifications"), locale: p.locale }); log.push({ notification_id: n.id, channel: ch.name, status: "sent" }); }
      catch (e) { log.push({ notification_id: n.id, channel: ch.name, status: "failed", error: (e as Error).message.slice(0, 300) }); }
    }));
  }));
  if (log.length) await db.from("notification_deliveries").insert(log);
  return { notifications: rows.length, sent: log.filter((x) => x.status === "sent").length, failed: log.filter((x) => x.status === "failed").length };
}
