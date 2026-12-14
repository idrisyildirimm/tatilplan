// Accessibility, layout, offline and transport checks on the seeded demo trip (npm run db:seed first).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const DEMO = "ada@demo.tripcrew.test";
let trip = "", group = "";
test.beforeAll(async () => {
  const { data } = await admin.from("trips").select("id,group_id,groups!inner(name)").eq("groups.name", "Yol Arkadaşları").like("name", "Kapadokya%").single();
  if (!data) throw new Error("Run `npm run db:seed` first"); trip = `/app/trips/${data.id}`; group = `/app/groups/${data.group_id}`;
});
async function login(p: Page) {
  await p.goto("/login"); await p.getByLabel("E-posta").fill(DEMO); await p.getByLabel("Şifre").fill(process.env.DEMO_PASSWORD!);
  await p.getByRole("button", { name: "Giriş yap" }).click(); await p.waitForURL("**/app");
}
const sections = ["", "/program", "/finance", "/finance?tab=payments", "/finance?tab=debts", "/map", "/hotels", "/transport", "/places", "/destinations", "/polls", "/tasks", "/documents", "/assistant", "/memories", "/reports", "/settings"];

for (const scheme of ["light", "dark"] as const) test(`no serious accessibility problem and no sideways scroll, ${scheme}`, async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  const bad: string[] = [];
  const check = async (path: string) => {
    await page.goto(path); await page.waitForTimeout(1200);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 1) bad.push(`${path} overflows by ${wide}px`);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude(".maplibregl-map").analyze();
    for (const v of r.violations) if (["serious", "critical"].includes(v.impact ?? "")) bad.push(`${path} ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" || ")}`);
  };
  for (const p of ["/", "/login", "/register"]) await check(p);
  await login(page);
  for (const p of ["/app", "/app/trips", "/app/trips/new", "/app/groups", group, `${group}?tab=members`, `${group}?tab=dates`, `${group}?tab=chat`, "/app/archive", "/app/notifications", "/app/profile", "/app/admin", ...sections.map((s) => trip + s)]) await check(p);
  expect(bad).toEqual([]);
});

test("sign-in form: wrong password, reset link, reduced motion", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" }); await page.goto("/login");
  await page.getByLabel("E-posta").fill(DEMO); await page.getByLabel("Şifre").fill("yanlis-sifre"); await page.keyboard.press("Enter");
  await expect(page.locator("form").getByRole("alert")).toBeVisible(); await expect(page.getByRole("button", { name: "Giriş yap" })).toBeEnabled();
  await page.getByRole("link", { name: "Şifremi unuttum" }).click(); await page.waitForURL("**/forgot-password"); await page.getByRole("heading", { name: "Şifreni yenile" }).waitFor(); await page.getByLabel("E-posta").fill(`yok-${Date.now()}@example.test`); await page.getByRole("button", { name: "Bağlantı gönder" }).click();
  await expect(page.getByRole("status")).toBeVisible(); await page.getByRole("link", { name: "Giriş sayfasına dön" }).first().click(); await page.waitForURL("**/login");
  await login(page); expect(errors).toEqual([]);
});

test("phone menu moves between sections and its plus button opens the right forms", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "phone only");
  await page.setViewportSize({ width: 320, height: 640 }); await login(page);
  const bar = page.getByRole("navigation", { name: "Alt menü", exact: true }), plus = page.getByRole("button", { name: "Yeni ekle" });
  await bar.getByRole("link", { name: "Gruplar" }).click(); await page.waitForURL("**/app/groups"); await expect(bar.locator("[aria-current=page]")).toHaveText("Gruplar");
  await plus.click(); const menu = page.getByRole("dialog", { name: "Ne eklemek istersin?" }); await expect(menu.getByRole("link")).toHaveCount(3); await page.waitForTimeout(900);
  const bad = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")); expect(bad.map((v) => v.id + v.nodes[0].html)).toEqual([]);
  await page.keyboard.press("Escape"); await expect(menu).toBeHidden(); await expect(plus).toBeFocused();
  for (let i = 0; i < 4; i++) { const form = page.getByRole("dialog", { name: "Yeni grup" }); await plus.click(); await menu.getByRole("link", { name: "Yeni grup" }).click(); await expect(form.locator(":focus")).toHaveCount(1); /* listens to keys once it has focus, a few ms after it is drawn */ await page.keyboard.press("Escape"); await expect(form).toBeHidden(); }
  await plus.click(); await menu.getByRole("link", { name: "Harcama ekle" }).click(); await expect(page.getByRole("dialog", { name: "Harcama ekle" })).toBeVisible(); await page.keyboard.press("Escape");
  for (const s of sections) { await page.goto(trip + s); await page.waitForTimeout(700); expect(await page.evaluate(() => document.documentElement.scrollWidth), s).toBe(320); }
});

test("programme and saved documents open without a connection", async ({ page, context }) => {
  test.skip(process.env.E2E_OFFLINE !== "1", "needs the production server: npm run build && npm start, then E2E_OFFLINE=1");
  await login(page); await page.evaluate(() => navigator.serviceWorker.ready); await page.goto(`${trip}/program`); await page.getByText("Testi kebabı akşamı").first().waitFor(); await page.goto(trip); await page.getByRole("heading", { name: "Kim ne ödedi, kim ne ödeyecek?" }).waitFor(); await page.goto(`${trip}/documents`); await page.getByText("Uçak biletleri").first().waitFor(); await page.waitForTimeout(3000);
  await context.setOffline(true);
  await page.goto(trip); await expect(page.getByRole("region", { name: "Kim ne ödedi, kim ne ödeyecek?" }).getByText("Can Demir")).toBeVisible();
  await page.goto(`${trip}/program`); await expect(page.getByText("Testi kebabı akşamı").first()).toBeVisible(); await expect(page.getByText("Göreme Açık Hava Müzesi").first()).toBeVisible();
  await page.goto(`${trip}/documents`); await expect(page.getByText("Uçak biletleri").first()).toBeVisible();
});

test("security headers, protected endpoints and manifest", async ({ request }) => {
  const h = (await request.get("/")).headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'"); expect(h["x-content-type-options"]).toBe("nosniff"); expect(h["x-powered-by"]).toBeUndefined();
  for (const u of ["/api/cron", "/api/admin"]) expect([401, 403]).toContain((await request.get(u)).status());
  for (const u of ["/api/ai", "/api/purge", "/api/notify", "/api/account"]) expect((await request.post(u, { data: {} })).status()).toBeGreaterThanOrEqual(400);
  const m = await (await request.get("/manifest.webmanifest")).json(); expect(m.display).toBe("standalone");
  for (const i of m.icons) expect((await request.get(i.src)).ok()).toBe(true);
});

test("front page tells the story, replays it and recalculates the sample", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/"); const replay = page.getByRole("button", { name: "Tekrar oynat" });
  await page.getByText("Haziran olur mu?").scrollIntoViewIfNeeded(); await expect(replay).toBeVisible({ timeout: 10_000 }); await expect(page.getByText("Plan hazır")).toBeVisible();
  await replay.click(); await expect(page.getByText("Haziran olur mu?")).toBeVisible(); await expect(replay).toBeVisible({ timeout: 10_000 });
  for (const [h, end] of [["Önce herkese uyan tarih", "16–20 Haziran, herkes müsait"], ["Sonra ortak karar", "Liman Otel kazandı"], ["Ve haritada kurulan günler", "Gün batımı"]]) {
    await page.getByRole("heading", { name: h }).evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - (innerWidth < 1024 ? 90 : innerHeight / 2 - 60))); await expect(page.getByText(end).locator("visible=true")).toHaveCount(1, { timeout: 8000 });
  }
  const total = page.getByText(/transferle kapanır/).last(), sums = page.locator('main [aria-live="polite"]').last(), before = await sums.innerText(); await total.scrollIntoViewIfNeeded();
  await page.getByRole("group", { name: "Villa için ödeyen" }).getByRole("button", { name: "Selin" }).click(); await expect(sums).not.toHaveText(before, { useInnerText: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.waitForTimeout(4000); // let the scene finish fading in
  const bad = (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")); expect(bad.map((v) => v.id + v.nodes[0].html)).toEqual([]);
  await page.locator("main").getByRole("link", { name: "Grubunu kur" }).last().click(); await page.waitForURL("**/register"); expect(errors).toEqual([]);
});
