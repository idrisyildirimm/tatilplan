// Renders the PNG icons from public/icons/icon.svg. Run: node scripts/make-icons.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const svg = readFileSync("public/icons/icon.svg", "utf8");
const b = await chromium.launch({ channel: process.env.PW_CHANNEL });
for (const [file, size, pad, bg] of [["icon-192", 192, 0.1, "#fff"], ["icon-512", 512, 0.1, "#fff"], ["maskable-512", 512, 0.2, "#fff"], ["apple-touch-icon", 180, 0.13, "#fff"]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>body{margin:0;background:${bg};display:grid;place-items:center;height:100vh}svg{width:${size * (1 - 2 * pad)}px}</style>${svg}`);
  await p.screenshot({ path: `public/icons/${file}.png` });
}
await b.close();
