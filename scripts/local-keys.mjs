// Gives the local Supabase its own secret instead of the published default, then writes the matching keys to .env.local.
// Needed before the app is reachable from outside this computer. Data is kept; everyone has to sign in again.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const CLI = "npx --yes supabase@2.58.5", env = "supabase/.env";
if (!existsSync(env) || !readFileSync(env, "utf8").includes("TRIPCREW_JWT_SECRET=")) appendFileSync(env, `TRIPCREW_JWT_SECRET=${randomBytes(48).toString("base64url")}\n`);
const config = readFileSync("supabase/config.toml", "utf8");
if (!config.includes("env(TRIPCREW_JWT_SECRET)")) writeFileSync("supabase/config.toml", config.replace("[auth]\nenabled = true\n", '[auth]\nenabled = true\n# From supabase/.env, created by `npm run db:keys`.\njwt_secret = "env(TRIPCREW_JWT_SECRET)"\n'));
execSync(`${CLI} stop`, { stdio: "ignore" });
execSync(`${CLI} start`, { stdio: "ignore" });
const out = execSync(`${CLI} status -o env`, { stdio: ["ignore", "pipe", "ignore"] }).toString(), get = (k) => out.match(new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m"))?.[1];
const anon = get("ANON_KEY"), service = get("SERVICE_ROLE_KEY");
if (!anon || !service) throw new Error("Supabase anahtarları okunamadı");
let local = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
for (const [k, v] of [["NEXT_PUBLIC_SUPABASE_URL", get("API_URL")], ["NEXT_PUBLIC_SUPABASE_ANON_KEY", anon], ["SUPABASE_SERVICE_ROLE_KEY", service]]) {
  const line = `${k}=${v}`, re = new RegExp(`^${k}=.*$`, "m");
  local = re.test(local) ? local.replace(re, () => line) : `${local}${local && !local.endsWith("\n") ? "\n" : ""}${line}\n`;
}
writeFileSync(".env.local", local);
console.log("Yerel anahtarlar yenilendi. Uygulamayı yeniden derle: npm run build");
