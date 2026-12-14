import { defineConfig, devices } from "@playwright/test";
try { process.loadEnvFile(".env.local"); } catch { /* already set */ }
// Uses the Chrome or Edge that is already installed: PW_CHANNEL=chrome npm run test:e2e
const channel = process.env.PW_CHANNEL ?? "msedge";
export default defineConfig({
  testDir: "tests/e2e", timeout: 90_000, expect: { timeout: 15_000 }, workers: 1, retries: 0, reporter: "list", outputDir: ".pw",
  use: { baseURL: process.env.E2E_URL ?? "http://localhost:3000", locale: "tr-TR", timezoneId: "Europe/Istanbul", trace: "off", screenshot: "only-on-failure", actionTimeout: 15_000 },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel } }, { name: "mobile", use: { ...devices["Pixel 7"], channel } }],
});
