/**
 * Containers have no scheduler of their own. With INTERNAL_CRON=true the server calls its reminder job every 10 minutes
 * and sends waiting notifications every 30 seconds, so a change reaches phones almost at once.
 * Run one instance only, or leave it off and call /api/cron from a scheduler.
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.INTERNAL_CRON !== "true") return;
  const secret = process.env.CRON_SECRET;
  if (!secret) { console.warn("INTERNAL_CRON is on but CRON_SECRET is missing: reminders will not be sent."); return; }
  const tick = async (q = "") => {
    try {
      const r = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/cron${q}`, { headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(120_000) });
      if (!r.ok) console.error("cron", r.status, await r.text());
    } catch (e) { console.error("cron", (e as Error).message); }
  };
  setTimeout(() => void tick(), 30_000).unref(); setInterval(() => void tick(), 600_000).unref();
  setInterval(() => void tick("?send=1"), 30_000).unref();
}
