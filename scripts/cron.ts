// Runs the reminder job every 10 minutes while you work locally. In production use vercel.json or any scheduler.
try { process.loadEnvFile(".env.local"); } catch { /* already set */ }
const url = `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/api/cron`;
async function tick() {
  try { const r = await fetch(url, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } }); console.log(new Date().toLocaleTimeString("tr"), r.status, await r.text()); }
  catch (e) { console.log(new Date().toLocaleTimeString("tr"), (e as Error).message); }
}
void tick(); setInterval(tick, 600_000);
