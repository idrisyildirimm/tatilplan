import { strToU8, zipSync } from "fflate";
import { msUntil } from "./dates";
import type { Activity, Hotel, Transport, Trip } from "./types";

export type Cell = string | number | null;
export function download(name: string, data: BlobPart, type: string) {
  const u = URL.createObjectURL(new Blob([data], { type })), a = document.createElement("a");
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30_000);
}
export const fileName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "TatilPlanla";

/** Semicolon separated with a BOM, so Turkish Excel opens it correctly. Text that looks like a formula is neutralised. */
export function toCsv(rows: Cell[][], sep = ";", decimal = ",") {
  return "\uFEFF" + rows.map((r) => r.map((c) => { if (c === null) return ""; if (typeof c === "number") return String(c).replace(".", decimal); const s = /^[=+\-@\t\r]/.test(c) ? `'${c}` : c; return /["\r\n;,]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(sep)).join("\r\n");
}

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
/** A small, valid .xlsx: bold header row, two-decimal numbers, column widths, frozen header. */
export function toXlsx(sheets: { name: string; rows: Cell[][] }[]): Uint8Array {
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", P = "http://schemas.openxmlformats.org/package/2006";
  const names = sheets.map((s, i) => s.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || `Sheet${i + 1}`);
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`${H}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`${H}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`${H}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`),
  };
  sheets.forEach((s, i) => {
    const w = (s.rows[0] ?? []).map((_, c) => Math.min(48, Math.max(10, ...s.rows.map((r) => String(r[c] ?? "").length + 2))));
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`${H}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${w.length ? `<cols>${w.map((x, c) => `<col min="${c + 1}" max="${c + 1}" width="${x}" customWidth="1"/>`).join("")}</cols>` : ""}<sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => { const a = `${col(x)}${y + 1}`; return c === null || c === "" ? "" : typeof c === "number" ? `<c r="${a}" s="2"><v>${c}</v></c>` : `<c r="${a}" t="inlineStr"${y === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${esc(c)}</t></is></c>`; }).join("")}</row>`).join("")}</sheetData></worksheet>`);
  });
  return zipSync(files);
}

// ───── calendar ─────
const z = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const utc = (day: string, time: string, zone: string) => { let at = new Date(`${day}T${time}:00Z`); for (let i = 0; i < 2; i++) at = new Date(at.getTime() + msUntil(day, time, zone, at)); return at; };
const txt = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line: string) { const e = new TextEncoder(); let out = "", n = 0; for (const ch of line) { const b = e.encode(ch).length; if (n + b > 74) { out += "\r\n "; n = 1; } out += ch; n += b; } return out; }
export interface IcsTrip { trip: Trip; activities: Activity[]; hotels: Hotel[]; transports: Transport[] }
/** iCalendar file with the programme, hotel stays and journeys. Times are stored in UTC from the trip's own time zone. */
export function toIcs({ alarm = 30, ...one }: IcsTrip & { alarm?: number }) { return toCalendar(one.trip.name, [one], alarm); }
/** One calendar with several trips, for the subscription feed. */
export function toCalendar(name: string, trips: IcsTrip[], alarm = 30) {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TatilPlanla//TR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${txt(name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H", ...trips.flatMap((x) => tripEvents(x, alarm)).flat(), "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
function tripEvents({ trip, activities, hotels, transports }: IcsTrip, alarm: number) {
  const ev: string[][] = [], add = (uid: string, summary: string, dates: string[], o: { location?: string; description?: string; geo?: [number, number]; alarm?: boolean } = {}) => ev.push(["BEGIN:VEVENT", `UID:${uid}@tripcrew`, `DTSTAMP:${z(new Date())}`, ...dates, `SUMMARY:${txt(summary)}`, ...(o.location ? [`LOCATION:${txt(o.location)}`] : []), ...(o.description ? [`DESCRIPTION:${txt(o.description)}`] : []), ...(o.geo ? [`GEO:${o.geo[0]};${o.geo[1]}`] : []), ...(o.alarm ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${txt(summary)}`, `TRIGGER:-PT${alarm}M`, "END:VALARM"] : []), "END:VEVENT"]);
  const d = (x: string) => x.replaceAll("-", ""), plus = (x: string) => new Date(Date.parse(x + "T00:00:00Z") + 86400_000).toISOString().slice(0, 10);
  add(trip.id, trip.name, [`DTSTART;VALUE=DATE:${d(trip.start_date)}`, `DTEND;VALUE=DATE:${d(plus(trip.end_date))}`, "TRANSP:TRANSPARENT"]);
  for (const a of activities) {
    const o = { location: [a.place_name, a.address].filter(Boolean).join(", "), description: [a.reservation, a.notes, a.reservation_url].filter(Boolean).join("\n"), geo: a.lat && a.lng ? ([a.lat, a.lng] as [number, number]) : undefined };
    if (!a.start_time) { add(a.id, a.title, [`DTSTART;VALUE=DATE:${d(a.day)}`, `DTEND;VALUE=DATE:${d(plus(a.day))}`], o); continue; }
    const from = a.start_time.slice(0, 5), to = a.end_time?.slice(0, 5), s = utc(a.day, from, trip.timezone), e = to ? utc(to <= from ? plus(a.day) : a.day, to, trip.timezone) : new Date(s.getTime() + 3600_000);
    add(a.id, a.title, [`DTSTART:${z(s)}`, `DTEND:${z(e)}`], { ...o, alarm: true });
  }
  for (const h of hotels) if (h.status === "booked" && h.check_in && h.check_out) add(h.id, h.name, [`DTSTART;VALUE=DATE:${d(h.check_in)}`, `DTEND;VALUE=DATE:${d(h.check_out)}`, "TRANSP:TRANSPARENT"], { location: h.address, description: h.reservation_no ?? "" });
  // journeys keep the printed local times: floating, because the departure place may be in another zone
  const f = (x: string) => x.slice(0, 19).replace(/[-:]/g, "").padEnd(15, "0");
  for (const x of transports) if (x.status !== "cancelled" && x.depart_at) add(x.id, `${x.from_place} – ${x.to_place}`, [`DTSTART:${f(x.depart_at)}`, ...(x.arrive_at && x.arrive_at > x.depart_at ? [`DTEND:${f(x.arrive_at)}`] : [])], { description: [x.company, x.ref_no, x.reservation_no].filter(Boolean).join(" "), alarm: true });
  return ev;
}
