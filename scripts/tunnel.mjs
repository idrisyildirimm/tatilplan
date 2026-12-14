// Opens the local app to the internet on a temporary https address (Cloudflare quick tunnel).
// Only the app and the four Supabase APIs the browser needs pass through. Studio, /mcp, /pg and the database never do.
// Needs: npm run db:keys (once), npm run build, cloudflared. Ctrl+C closes the address.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";

process.loadEnvFile(".env.local");
const APP = Number(process.env.TUNNEL_APP_PORT ?? 3001), GATE = Number(process.env.TUNNEL_GATE_PORT ?? 3100), supa = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
const iss = JSON.parse(Buffer.from(process.env.SUPABASE_SERVICE_ROLE_KEY.split(".")[1] ?? "", "base64url").toString() || "{}");
if (!readFileSync("supabase/config.toml", "utf8").includes("env(TRIPCREW_JWT_SECRET)") || !["127.0.0.1", "localhost"].includes(supa.hostname) || iss.role !== "service_role") { console.error("Önce çalıştır: npm run db:keys, sonra npm run build"); process.exit(1); }

const API = /^\/(auth|rest|realtime|storage)\/v1\//;
/** Where a request may go, or null. Encoded dots and slashes could climb out of an allowed path, so they are refused. */
function target(raw) {
  const path = raw.split("?")[0];
  if (!raw.startsWith("/") || path.includes("//") || path.includes("\\") || /(^|\/)\.\.?(\/|$)/.test(path) || /%(2e|5c)/i.test(path)) return null;
  if (/%2f/i.test(path) && API.test(path)) return null;
  return API.test(path) ? { host: supa.hostname, port: Number(supa.port), api: true } : { host: "127.0.0.1", port: APP, api: false };
}
const deny = (res) => { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("Not found"); };
const server = http.createServer((req, res) => {
  const to = target(req.url);
  if (!to) return deny(res);
  const up = http.request({ host: to.host, port: to.port, method: req.method, path: req.url, headers: { ...req.headers, "x-forwarded-proto": "https", "x-forwarded-host": req.headers.host } }, (r) => { res.writeHead(r.statusCode, { ...r.headers, "x-robots-tag": "noindex" }); r.pipe(res); });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  res.on("close", () => up.destroy());
  req.pipe(up);
});
server.on("upgrade", (req, socket, head) => { // realtime
  socket.on("error", () => socket.destroy());
  if (!req.url.startsWith("/realtime/v1/") || !target(req.url)) return socket.destroy();
  const up = http.request({ host: supa.hostname, port: supa.port, method: req.method, path: req.url, headers: req.headers });
  up.on("upgrade", (r, s, h) => {
    const lines = []; for (let i = 0; i < r.rawHeaders.length; i += 2) lines.push(`${r.rawHeaders[i]}: ${r.rawHeaders[i + 1]}`);
    socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join("\r\n")}\r\n\r\n`);
    if (h.length) socket.write(h); if (head.length) s.write(head);
    s.on("error", () => socket.destroy()); s.on("close", () => socket.destroy()); socket.on("close", () => s.destroy());
    s.pipe(socket); socket.pipe(s);
  });
  up.on("response", () => socket.destroy()); up.on("error", () => socket.destroy());
  up.end();
});

const kids = [];
const stop = (code = 0) => { for (const k of kids) k.kill(); server.close(); process.exit(code); };
process.on("SIGINT", () => stop()); process.on("SIGTERM", () => stop());
server.on("error", (e) => { console.error(e.message); stop(1); });
server.listen(GATE, "127.0.0.1", () => {
  const cf = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${GATE}`], { stdio: ["ignore", "ignore", "pipe"] });
  kids.push(cf);
  cf.on("error", () => { console.error("cloudflared bulunamadı: winget install Cloudflare.cloudflared"); stop(1); });
  cf.on("exit", () => { console.error("Tünel kapandı"); stop(1); });
  let seen = false, log = "";
  cf.stderr.on("data", (d) => {
    if (seen) return;
    log = (log + d).slice(-8000);
    const url = log.match(/https:\/\/[a-z0-9]+(-[a-z0-9]+)+\.trycloudflare\.com/)?.[0];
    if (!url) return;
    seen = true;
    const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(APP), "-H", "127.0.0.1"], { stdio: "inherit", env: { ...process.env, PUBLIC_ORIGIN: url } });
    kids.push(app); app.on("exit", () => { console.error("Uygulama durdu"); stop(1); });
    console.log(`\nDış adres: ${url}\n`);
  });
});
