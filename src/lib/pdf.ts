"use client";
import { jsPDF } from "jspdf";
import autoTable, { type RowInput } from "jspdf-autotable";

export interface PdfTable { title: string; head: string[]; body: RowInput[]; right?: number[]; empty?: string }
let fonts: Promise<string[]> | undefined;
const load = () => (fonts ??= Promise.all(["Regular", "Bold"].map(async (w) => { const r = await fetch(`/fonts/NotoSans-${w}.ttf`); if (!r.ok) throw new Error("Failed to fetch"); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }))).catch((e) => { fonts = undefined; throw e; });

/** A4 report with an embedded font, so Turkish letters and the lira sign print correctly. */
export async function makePdf(o: { title: string; sub: string; lines?: string[]; tables: PdfTable[]; footer: string }) {
  const [reg, bold] = await load(), p = new jsPDF({ unit: "pt", format: "a4", compress: true }), W = p.internal.pageSize.getWidth(), H = p.internal.pageSize.getHeight(), x = 40;
  p.addFileToVFS("r.ttf", reg); p.addFont("r.ttf", "Noto", "normal"); p.addFileToVFS("b.ttf", bold); p.addFont("b.ttf", "Noto", "bold");
  p.setFillColor(29, 78, 158); p.rect(0, 0, W, 92, "F"); p.setTextColor(255); p.setFont("Noto", "bold").setFontSize(20).text(p.splitTextToSize(o.title, W - 80)[0], x, 44); p.setFont("Noto", "normal").setFontSize(10.5).text(p.splitTextToSize(o.sub, W - 80)[0], x, 66);
  let y = 118; p.setTextColor(18, 33, 58).setFontSize(10.5);
  for (const line of o.lines ?? []) for (const s of p.splitTextToSize(line, W - 80) as string[]) { p.text(s, x, y); y += 15; }
  for (const t of o.tables) {
    if (y > H - 130) { p.addPage(); y = 50; }
    y += 14; p.setFont("Noto", "bold").setFontSize(13).setTextColor(18, 33, 58).text(t.title, x, y); y += 8;
    if (!t.body.length) { p.setFont("Noto", "normal").setFontSize(10).setTextColor(82, 97, 122).text(t.empty ?? "-", x, y + 12); y += 24; continue; }
    autoTable(p, { startY: y, head: t.head.length ? [t.head] : undefined, body: t.body, margin: { left: x, right: x, bottom: 46 }, theme: "plain", styles: { font: "Noto", fontSize: 9.5, cellPadding: { top: 5, bottom: 5, left: 4, right: 4 }, textColor: [18, 33, 58], lineColor: [214, 223, 233], lineWidth: { bottom: 0.6 }, overflow: "linebreak" }, headStyles: { font: "Noto", fontStyle: "bold", textColor: [82, 97, 122] }, columnStyles: { ...(t.head.length ? {} : { 0: { cellWidth: 82 }, 2: { cellWidth: 110 } }), ...Object.fromEntries((t.right ?? []).map((i) => [i, { halign: "right" as const, ...(t.head.length ? {} : { cellWidth: 110 }) }])) }, didParseCell: (c) => { if (c.section === "head" && t.right?.includes(c.column.index)) c.cell.styles.halign = "right"; }, rowPageBreak: "avoid" });
    y = (p as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  }
  const n = p.getNumberOfPages();
  for (let i = 1; i <= n; i++) { p.setPage(i).setFont("Noto", "normal").setFontSize(8.5).setTextColor(82, 97, 122); p.text(o.footer, x, H - 22); p.text(`${i} / ${n}`, W - x, H - 22, { align: "right" }); }
  return p.output("blob");
}
