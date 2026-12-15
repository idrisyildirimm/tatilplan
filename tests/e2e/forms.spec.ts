// Every remaining form and list, on a throwaway group: travel plans, people, dates, announcements, memories, drag and drop.
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("E2E tests only run against a local Supabase");
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
const email = `e2e-${randomUUID()}@example.test`, password = randomUUID();
let uid = "", gid = "", tid = "";
test.beforeAll(async () => {
  const u = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Form Test", locale: "tr" } }); uid = u.data.user!.id;
  const me = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } }); await me.auth.signInWithPassword({ email, password });
  const g = await me.rpc("create_group", { p_name: "Form Ekibi", p_description: "" }); if (g.error) throw new Error(g.error.message); gid = g.data;
  const { data: tr } = await admin.from("travelers").select("id").eq("group_id", gid);
  const t = await me.rpc("create_trip", { p: { group_id: gid, name: "Form Tatili", description: "", start_date: day(30), end_date: day(34), timezone: "Europe/Istanbul", budget: 0, currency: "TRY", destinations: [], travelers: tr!.map((x) => x.id) } }); if (t.error) throw new Error(t.error.message); tid = t.data;
});
test.afterAll(async () => { if (gid) await admin.from("groups").delete().eq("id", gid); if (uid) await admin.auth.admin.deleteUser(uid); });

test("every form saves and shows its result", async ({ page: p }) => {
  test.setTimeout(240_000);
  const d = p.getByRole("dialog"), T = `/app/trips/${tid}`, G = `/app/groups/${gid}`, btn = (n: string | RegExp) => p.getByRole("button", { name: n }).first();
  const save = async () => { await d.getByRole("button", { name: "Kaydet", exact: true }).click(); await expect(d).toBeHidden(); };
  await p.goto("/login"); await p.getByLabel("E-posta").fill(email); await p.getByLabel("Şifre").fill(password); await btn("Giriş yap").click(); await p.waitForURL("**/app");
  await test.step("hotel, room, payment plan", async () => {
    await p.goto(`${T}/hotels`); await btn("Otel ekle").click(); await d.getByLabel("Otel adı").fill("Deneme Otel"); await d.getByLabel("Toplam fiyat").fill("5000"); await d.getByLabel("Kapora").fill("1000"); await save();
    await expect(p.getByText("Deneme Otel").first()).toBeVisible(); await btn(/Deneme Otel/).click(); await p.getByRole("menuitem", { name: "Rezerve edildi olarak işaretle" }).click(); await btn("Oda ekle").click(); await d.getByLabel("Oda adı").fill("101"); await save(); await expect(p.getByText("101").first()).toBeVisible();
  });
  await test.step("transport", async () => { await p.goto(`${T}/transport`); await btn("Yolculuk ekle").click(); await d.getByLabel("Nereden").fill("Ercan"); await d.getByLabel("Nereye").fill("Antalya"); await d.getByLabel("Varış").fill(`${day(30)}T11:00`); await save(); await expect(p.getByText("Antalya").first()).toBeVisible(); });
  await test.step("destination", async () => { await p.goto(`${T}/destinations`); await p.getByRole("main").getByRole("textbox").first().fill("Bodrum, Türkiye"); await btn(/olarak elle ekle/).click(); await expect(p.getByRole("heading", { name: /Bodrum/ }).first()).toBeVisible(); });
  await test.step("place, favourite", async () => { await p.goto(`${T}/places`); await btn("Elle ekle").click(); await d.getByLabel("Ad", { exact: true }).fill("Deneme Kafe"); await save(); await btn(/Listemiz/).click(); await expect(p.getByText("Deneme Kafe")).toBeVisible(); await btn("Favorilere ekle").click(); await expect(btn(/Favorilerden çıkar/)).toBeVisible(); });
  await test.step("tasks", async () => { await p.goto(`${T}/tasks`); await btn("Görev ekle").click(); await d.getByLabel("Görev").fill("Güneş kremi al"); await save(); const box = p.getByRole("checkbox", { name: /Güneş kremi al/ }); await box.click(); await expect(p.getByText("Güneş kremi al")).toBeVisible(); });
  await test.step("memories", async () => { await p.goto(`${T}/memories`); await p.locator('input[type="file"]').first().setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: readFileSync("public/icons/icon-512.png") }); await expect(p.getByText("Albüm boş")).toBeHidden(); await p.getByRole("main").locator("textarea").fill("Harikaydı"); await btn("4 yıldız").click(); await btn("Yorumu kaydet").click(); await expect(p.getByText("Yorumun kaydedildi")).toBeVisible(); });
  await test.step("trip settings", async () => { await p.goto(`${T}/settings`); await p.getByLabel("Tatil adı").fill("Form Tatili 2"); await p.getByRole("main").getByRole("button", { name: "Kaydet", exact: true }).first().click(); await expect(p.getByText("Form Tatili 2").first()).toBeVisible(); });
  await test.step("members, parties, announcement, availability", async () => {
    await p.goto(`${G}?tab=members`); await btn("Kişi ekle").click(); await d.getByLabel("E-posta").fill("kimse-yok@example.test"); await d.getByRole("button", { name: "Ekle", exact: true }).click(); await expect(d.getByText("adresiyle kayıtlı bir hesap yok")).toBeVisible(); await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Ekle", exact: true }).first().click(); await d.getByLabel("Ad", { exact: true }).fill("Minik"); await save(); await expect(p.getByText("Minik").first()).toBeVisible();
    await p.goto(`${G}?tab=announcements`); await btn("Duyuru yaz").click(); await d.getByLabel("Başlık").fill("Pasaportlar"); await btn("Yayınla").click(); await expect(p.getByText("Pasaportlar")).toBeVisible();
    await p.goto(`${G}?tab=dates`); await btn("Sonraki ay").click(); const cells = p.getByRole("button", { name: /^10 / }); await cells.first().click(); await p.getByRole("button", { name: /^18 / }).first().click(); await expect.poll(async () => (await admin.from("availability").select("*", { count: "exact", head: true }).eq("user_id", uid)).count).toBeGreaterThan(0);
  });
  await test.step("drag an activity with the keyboard, then with the pointer", async () => {
    await admin.from("activities").insert(["Birinci", "İkinci"].map((title, i) => ({ trip_id: tid, day: day(30), title, position: i, created_by: uid }))).throwOnError();
    await p.goto(`${T}/program`); const order = () => p.getByRole("main").getByRole("heading", { level: 4 }).allTextContents(); await expect.poll(order).toEqual(["Birinci", "İkinci"]);
    const h = p.getByRole("button", { name: "Birinci sırasını değiştir" }); await h.focus(); await p.keyboard.press("Space"); await p.waitForTimeout(300); await p.keyboard.press("ArrowDown"); await p.waitForTimeout(300); await p.keyboard.press("Space"); await expect.poll(order).toEqual(["İkinci", "Birinci"]);
    await p.waitForTimeout(800); await p.reload(); await expect.poll(order).toEqual(["İkinci", "Birinci"]);
    const a = (await h.boundingBox())!, b = (await p.getByRole("button", { name: "İkinci sırasını değiştir" }).boundingBox())!; await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(a.x + a.width / 2, a.y - 15, { steps: 6 }); await p.mouse.move(b.x + b.width / 2, b.y - 4, { steps: 10 }); await p.mouse.up(); await expect.poll(order).toEqual(["Birinci", "İkinci"]);
  });
  await test.step("profile", async () => { await p.goto("/app/profile"); await p.getByLabel(/Ad soyad/).fill("Form Testi"); await p.getByRole("button", { name: "Kaydet", exact: true }).first().click(); await expect(p.getByText("Kaydedildi").first()).toBeVisible(); });
});
