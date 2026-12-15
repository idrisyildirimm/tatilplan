import { describe, expect, it } from "vitest";
import { smartPack } from "@/lib/packing";
import { toCalendar } from "@/lib/exports";
import type { Activity, Trip } from "@/lib/types";

const base = { nights: 4, weather: null, categories: [], titles: [], countries: ["TR"], flight: false, kids: false };
const names = (x: ReturnType<typeof smartPack>) => x.map((i) => i.tr);

describe("smartPack", () => {
  it("only lists the basics when nothing else is known", () => {
    const n = names(smartPack(base));
    expect(n).toContain("Kimlik kartı");
    expect(n).not.toContain("Pasaport");
    expect(n).not.toContain("Güneş kremi");
    expect(n).not.toContain("Priz adaptörü");
  });
  it("follows the weather, with the numbers as the reason", () => {
    const hot = smartPack({ ...base, weather: [{ max: 33, min: 22, rain: 10 }, { max: 31, min: 21, rain: 70 }] });
    expect(names(hot)).toEqual(expect.arrayContaining(["Güneş kremi", "Yağmurluk ya da katlanır şemsiye"]));
    expect(hot.find((i) => i.tr === "Güneş kremi")!.why.tr).toContain("33°");
    expect(names(smartPack({ ...base, weather: [{ max: 4, min: -2, rain: 0 }] }))).toContain("Mont, bere ve eldiven");
  });
  it("reads the plans, the countries and the travel", () => {
    const n = names(smartPack({ ...base, countries: ["GB"], titles: ["Dağ tırmanışı", "Tekne turu"], flight: true, kids: true }));
    expect(n).toEqual(expect.arrayContaining(["Pasaport", "Priz adaptörü", "Yürüyüş ayakkabısı", "Mayo ve havlu", "Uçak için boyun yastığı ve kulaklık", "Çocuklar için atıştırmalık ve oyuncak"]));
    expect(names(smartPack({ ...base, countries: ["DE"] }))).not.toContain("Priz adaptörü");
  });
});

describe("calendar feed", () => {
  it("puts several trips in one calendar, all-day ends exclusive", () => {
    const trip = (id: string, name: string, a: string, b: string) => ({ id, name, start_date: a, end_date: b, timezone: "Europe/Istanbul" }) as unknown as Trip;
    const act = { id: "a1", title: "Kahvaltı, Kaş", day: "2027-07-01", start_time: "09:30:00", end_time: "10:30:00", place_name: "Kaş", address: "", reservation: "", notes: "", reservation_url: null, lat: null, lng: null } as unknown as Activity;
    const ics = toCalendar("Tatillerim", [{ trip: trip("t1", "Kaş", "2027-07-01", "2027-07-05"), activities: [act], hotels: [], transports: [] }, { trip: trip("t2", "Roma", "2027-09-01", "2027-09-03"), activities: [], hotels: [], transports: [] }]);
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics).toContain("X-WR-CALNAME:Tatillerim");
    expect(ics).toContain("DTSTART:20270701T063000Z"); // 09:30 in Istanbul
    expect(ics).toContain("DTEND;VALUE=DATE:20270706");
    expect(ics).toContain("SUMMARY:Kahvaltı\\, Kaş");
    expect(ics).toContain("UID:t2@tripcrew");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
});

import { allocate, suggestRooms } from "@/lib/allocate";
describe("allocate", () => {
  const P = (id: string, party: string | null = null, kind: "adult" | "child" = "adult") => ({ id, party_id: party, kind });
  it("keeps a family together and fills the rest best-fit", () => {
    const r = allocate([P("a", "f"), P("b", "f"), P("c", "f", "child"), P("d"), P("e")], [{ id: "r1", capacity: 2 }, { id: "r2", capacity: 3 }]);
    expect(r.put.r2.sort()).toEqual(["a", "b", "c"]);
    expect(r.put.r1.sort()).toEqual(["d", "e"]);
    expect(r.left).toEqual([]);
  });
  it("splits a family only when nothing holds it, adults first, and reports who is left", () => {
    const r = allocate([P("a", "f"), P("k1", "f", "child"), P("k2", "f", "child"), P("b", "f"), P("x")], [{ id: "c1", capacity: 2 }, { id: "c2", capacity: 2 }]);
    expect(r.put.c1[0] === "a" || r.put.c2[0] === "a").toBe(true);
    expect(Object.values(r.put).flat().length + r.left.length).toBe(5);
    expect(r.left.length).toBe(1);
  });
  it("suggests a room per family and pairs the rest", () => {
    expect(suggestRooms([P("a", "f"), P("b", "f"), P("x"), P("y"), P("z")]).map((r) => r.ids.length)).toEqual([2, 2, 1]);
  });
});
