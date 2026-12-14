// The whole product once: two new people, a group, a trip, money, a settlement, documents and exports.
// Needs the local Supabase and a running app. Creates throwaway accounts and removes them again.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("E2E tests only run against a local Supabase");
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
const emails: string[] = [];
let errors: string[] = [];
function watch(p: Page) { p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); }); p.on("response", (r) => { if (r.status() >= 500 && r.url().includes("localhost:3000")) errors.push(`${r.status()} ${r.url()}`); }); }
async function register(p: Page, name: string) {
  const email = `e2e-${randomUUID()}@example.test`; emails.push(email);
  await p.getByLabel("Ad soyad").fill(name); await p.getByLabel("E-posta").fill(email); await p.getByLabel("Şifre").fill(randomUUID());
  await p.getByRole("button", { name: "Hesap oluştur" }).click();
}
async function person(browser: Browser, info: { project: { use: object } }) { const c = await browser.newContext(info.project.use); const p = await c.newPage(); watch(p); return p; }
const dialog = (p: Page) => p.getByRole("dialog");
const toast = (p: Page, s: string | RegExp) => expect(p.getByText(s).first()).toBeVisible();

test.beforeEach(() => { errors = []; });
test.afterAll(async () => {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 }), ids = (data?.users ?? []).filter((u) => emails.includes(u.email!)).map((u) => u.id);
  if (ids.length) await admin.from("groups").delete().in("created_by", ids);
  for (const id of ids) await admin.auth.admin.deleteUser(id);
});

test("group trip from sign-up to settled debts", async ({ browser }, info) => {
  test.setTimeout(300_000);
  const a = await person(browser, info), b = await person(browser, info);
  // sign up, group, invite
  await a.goto("/register"); await register(a, "Aylin Test"); await a.waitForURL("**/app");
  await a.goto("/app/groups"); await a.getByRole("button", { name: "Grup kur" }).first().click();
  await dialog(a).getByLabel("Grup adı").fill("Test Ekibi"); await dialog(a).getByRole("button", { name: "Grubu kur" }).click();
  await a.waitForURL("**/app/groups/*-*"); const group = a.url().split("?")[0];
  await a.goto(`${group}?tab=members`); await a.getByRole("button", { name: "Davet et" }).click(); await dialog(a).getByRole("button", { name: /oluştur/ }).click();
  await expect(dialog(a).getByAltText("Davet QR kodu")).toBeVisible();
  const { data: g } = await admin.from("group_invites").select("code").eq("group_id", group.split("/").pop()!).single();
  await a.keyboard.press("Escape");
  await b.goto(`/join/${g!.code}`); await b.getByRole("link", { name: /Hesap oluştur|kayıt/i }).first().click(); await register(b, "Burak Test");
  await b.waitForURL("**/join/**"); await b.getByRole("button", { name: /katıl/i }).click(); await b.waitForURL("**/app/groups/**");
  // realtime: the admin sees the new member without reloading
  await expect(a.getByText("Burak Test").first()).toBeVisible();
  // chat in real time
  await a.goto(`${group}?tab=chat`); await b.goto(`${group}?tab=chat`); await b.waitForTimeout(2500);
  await a.getByRole("textbox").fill("Merhaba ekip"); await a.keyboard.press("Enter"); await expect(b.getByText("Merhaba ekip")).toBeVisible();

  // trip
  await a.goto("/app/trips/new"); await a.getByLabel("Tatil adı").fill("Girne Testi"); await a.getByLabel("Şehir ara").fill("Girne, KKTC"); await a.getByRole("button", { name: /olarak elle ekle/ }).click();
  await a.getByLabel("Gidiş").fill(day(20)); await a.getByLabel("Dönüş").fill(day(23)); await a.getByLabel("Tahmini toplam bütçe").fill("10000");
  await a.getByRole("button", { name: "Tatili oluştur" }).click(); await a.waitForURL(/\/app\/trips\/[0-9a-f-]{36}/); const trip = a.url().split("?")[0];
  await expect(a.getByRole("heading", { name: "Girne Testi" }).first()).toBeVisible(); await expect(a.getByRole("timer")).toBeVisible();

  // programme with a clash
  await a.goto(`${trip}/program`);
  for (const [t, s, e] of [["Kale gezisi", "10:00", "12:00"], ["Liman kahvesi", "11:30", "12:30"]]) {
    await a.getByRole("button", { name: "Aktivite ekle" }).first().click(); await dialog(a).getByLabel("Aktivite", { exact: true }).fill(t); await dialog(a).getByLabel("Başlangıç").fill(s); await dialog(a).getByLabel("Bitiş").fill(e); await dialog(a).getByRole("button", { name: "Programa ekle" }).click(); await expect(dialog(a)).toBeHidden();
  }
  await toast(a, /2 aktivitenin saati çakışıyor/);

  // money: 900 split equally, paid by Aylin
  await a.goto(`${trip}/finance`); await a.getByRole("button", { name: "Harcama ekle" }).click();
  await dialog(a).getByLabel("Tutar").fill("900"); await dialog(a).getByLabel("Ne için?").fill("Yemek"); await dialog(a).getByRole("button", { name: "Kaydet" }).click(); await toast(a, "Harcama kaydedildi");
  // an instalment plan and a partial payment
  await a.getByRole("button", { name: "Ödemeler" }).click(); await a.getByRole("button", { name: "Ödeme ya da taksit ekle" }).click();
  await dialog(a).getByLabel("Ne ödenecek?").fill("Villa"); await dialog(a).getByLabel("Toplam tutar").fill("1000"); await dialog(a).getByLabel("Ödeme türü").selectOption("installment"); await dialog(a).getByLabel("Taksit sayısı").fill("3"); await dialog(a).getByLabel("Son ödeme tarihi").fill(day(5)); await dialog(a).getByRole("button", { name: "Kaydet" }).click();
  await expect(a.getByRole("heading", { name: "Villa 3/3" })).toBeVisible(); await expect(a.getByText("₺333,34").first()).toBeVisible();
  await a.getByRole("button", { name: "Yapılan ödemeyi kaydet" }).first().click(); await dialog(a).getByLabel("Tutar").fill("100"); await dialog(a).getByRole("button", { name: "Kaydet" }).click(); await expect(a.getByText("Kısmen ödendi")).toBeVisible();

  // both people see who paid and who still pays; a bill without a payer can be given to someone
  const board = (p: Page) => p.getByRole("region", { name: "Kim ne ödedi, kim ne ödeyecek?" }), row = (p: Page, name: string) => board(p).getByRole("button", { name: new RegExp(`^(\\S+ )?${name}`) });
  await b.goto(trip); await a.goto(trip);
  for (const p of [a, b]) { await expect(row(p, "Aylin Test")).toContainText("₺1.000"); await expect(row(p, "Burak Test")).toContainText("₺500"); await expect(board(p).getByText("Kimin ödeyeceği belli değil")).toBeVisible(); }
  await a.getByLabel("Villa 2/3: kim ödeyecek?").selectOption({ label: "Burak Test" });
  for (const p of [a, b]) await expect(row(p, "Burak Test")).toContainText("₺833,33"); // 500 debt + 333.33 bill, live on the other screen too
  await row(b, "Burak Test").click(); await expect(board(b).getByRole("link", { name: /Villa 2\/3/ })).toBeVisible();

  // Burak owes 450 + 50, reports it, Aylin confirms
  await b.goto(`${trip}/finance?tab=debts`); await expect(b.getByText("₺500").first()).toBeVisible(); await b.getByRole("button", { name: "Ödendi olarak bildir" }).click(); await dialog(b).getByRole("button", { name: "Bildir" }).click();
  await a.goto(`${trip}/finance?tab=debts`); await a.getByRole("button", { name: "Aldım" }).click(); await expect(a.getByText("Hesaplar denk, kimsenin borcu yok")).toBeVisible(); await expect(b.getByText("Hesaplar denk, kimsenin borcu yok")).toBeVisible();

  // documents are private until shared
  await a.goto(`${trip}/documents`); await a.getByRole("button", { name: "Belge yükle" }).first().click();
  await dialog(a).locator('input[type="file"]').setInputFiles({ name: "pasaport.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>") });
  await dialog(a).getByLabel("Belge adı").fill("Gizli pasaport"); await dialog(a).getByRole("button", { name: "Yükle" }).click(); await expect(a.getByText("Gizli pasaport")).toBeVisible();
  await b.goto(`${trip}/documents`); await expect(b.getByText("Burada belge yok")).toBeVisible();

  // poll, live result
  await a.goto(`${trip}/polls`); await a.getByRole("button", { name: "Oylama başlat" }).first().click(); await dialog(a).getByLabel("Soru").fill("Nerede yiyelim?"); await dialog(a).getByLabel("1. seçenek").fill("Liman"); await dialog(a).getByLabel("2. seçenek").fill("Dağ"); await dialog(a).getByRole("button", { name: /başlat|oluştur/i }).last().click();
  await b.goto(`${trip}/polls`); await b.getByRole("button", { name: /Liman/ }).click(); await expect(a.getByText("1 / 2 kişi oy verdi")).toBeVisible();

  // exports
  await a.goto(`${trip}/reports`); await a.waitForTimeout(1500);
  const save = async (name: string, n = 0) => { const [d] = await Promise.all([a.waitForEvent("download"), a.getByRole("button", { name }).nth(n).click()]); return { name: d.suggestedFilename(), body: readFileSync(await d.path()) }; };
  expect((await save("PDF indir")).body.subarray(0, 5).toString()).toBe("%PDF-"); expect((await save("PDF indir", 1)).body.length).toBeGreaterThan(5000);
  expect((await save("Excel indir")).body.subarray(0, 2).toString()).toBe("PK"); expect((await save("CSV indir")).body.toString()).toContain("Yemek;"); const ics = (await save("Takvim dosyasını indir")).body.toString(); expect(ics).toContain("SUMMARY:Kale gezisi"); expect(ics).toContain("BEGIN:VALARM");
  expect(errors).toEqual([]);
});

test("an outsider cannot open someone else's trip", async ({ browser }, info) => {
  const { data } = await admin.from("trips").select("id").limit(1), p = await person(browser, info);
  await p.goto("/app/trips"); await p.waitForURL("**/login**");
  await p.goto("/register"); await register(p, "Yabancı"); await p.waitForURL("**/app");
  if (data?.[0]) { await p.goto(`/app/trips/${data[0].id}`); await expect(p.getByText(/bulunamadı/)).toBeVisible(); }
  await p.goto("/app/admin"); await expect(p.getByText("Bu sayfa yönetici hesabı ister")).toBeVisible(); expect((await p.request.get("/api/admin")).status()).toBe(403);
});
