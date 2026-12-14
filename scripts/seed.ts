// Sample data: one group, four members, two children, three kinds of trips (running, upcoming, finished).
// Landmarks and coordinates are real. Hotels, prices and bookings are invented and labelled "Örnek".
// npm run db:seed            local Supabase
// npm run db:seed -- --force a hosted project (only touches the demo accounts' own data)
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { jsPDF } from "jspdf";
import { randomBytes, randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { round2, splitByParty, splitEqual, toBase, type Currency, type Share } from "../src/lib/money";

process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!/127\.0\.0\.1|localhost/.test(URL_) && !process.argv.includes("--force")) { console.error("Bu adres yerel değil. Barındırılan projeye örnek veri yazmak için --force ekle."); process.exit(1); }
const opts = { auth: { persistSession: false, autoRefreshToken: false } }, admin = createClient(URL_, KEY, opts), DOMAIN = "demo.tripcrew.test";
let password = process.env.DEMO_PASSWORD;
if (!password) { password = randomBytes(9).toString("base64url"); appendFileSync(".env.local", `\n# Örnek hesapların (ada@, mert@, elif@, can@ ${DOMAIN}) ortak şifresi\nDEMO_PASSWORD=${password}\n`); }

const ok = <R extends { data: unknown; error: { message: string } | null }>(r: R) => { if (r.error) throw new Error(r.error.message); return r.data as NonNullable<Exclude<R, { error: { message: string } }>["data"]>; };
const done = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); };
const day = (n: number) => new Date(Date.now() + 3 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);
interface U { id: string; db: SupabaseClient }

async function photo(title: string, width = 1600) {
  try {
    const r = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(`File:${title}`)}&prop=imageinfo&iiprop=url|extmetadata&iiextmetadatafilter=Artist|LicenseShortName&iiurlwidth=${width}`, { headers: { "User-Agent": "TatilPlanla/1.0 (group trip planner)" }, signal: AbortSignal.timeout(15000) });
    const i = (Object.values((await r.json()).query.pages)[0] as { imageinfo: { thumburl: string; extmetadata: Record<string, { value: string }> }[] }).imageinfo[0];
    return { url: i.thumburl, credit: `${(i.extmetadata.Artist?.value ?? "Wikimedia Commons").replace(/<[^>]*>/g, "").trim().slice(0, 80)}, ${i.extmetadata.LicenseShortName?.value ?? ""}, Wikimedia Commons` };
  } catch { console.warn(`Fotoğraf alınamadı: ${title}`); return { url: null, credit: null }; }
}
async function user(key: string, full_name: string, extra: object): Promise<U> {
  const email = `${key}@${DOMAIN}`, list = ok(await admin.auth.admin.listUsers({ perPage: 1000 })).users.find((u) => u.email === email);
  const id = list ? (ok(await admin.auth.admin.updateUserById(list.id, { password })), list.id) : ok(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } })).user!.id;
  ok(await admin.from("profiles").update({ full_name, ...extra }).eq("id", id).select());
  const db = createClient(URL_, ANON, { auth: { ...opts.auth, storageKey: key } });
  ok(await db.auth.signInWithPassword({ email, password: password! }));
  return { id, db };
}

async function main() {
  const ada = await user("ada", "Ada Yılmaz", { is_platform_admin: true, phone: "+905550000001", preferences: "Müze ve yürüyüş sever. Vejetaryen.", emergency_name: "Örnek Yakını", emergency_phone: "+905550000099" });
  const mert = await user("mert", "Mert Yılmaz", { phone: "+905550000002", preferences: "Erken kalkar, fotoğraf çeker." });
  const elif = await user("elif", "Elif Kaya", { phone: "+905550000003", preferences: "Çocuklarla sakin program ister." });
  const can = await user("can", "Can Demir", { phone: "+905550000004", preferences: "Gece hayatı ve yerel mutfak." });
  // start clean: only groups created by the demo accounts
  const old = ok(await admin.from("groups").select("id").in("created_by", [ada.id]));
  for (const g of old) {
    const d = ok(await admin.from("documents").select("path").eq("group_id", g.id)), m = ok(await admin.from("memories").select("path,trips!inner(group_id)").eq("trips.group_id", g.id));
    if (d.length) await admin.storage.from("documents").remove(d.map((x) => x.path)); if (m.length) await admin.storage.from("memories").remove(m.map((x) => x.path));
    ok(await admin.from("groups").delete().eq("id", g.id).select("id"));
  }
  await admin.from("notifications").delete().in("user_id", [ada.id, mert.id, elif.id, can.id]);

  const [kap, rom, ant, ath] = await Promise.all(["Cappadocia Aerial View Landscape.jpg", "Rome Skyline (8012016319).jpg", "Roman Harbour of Antalya - 2014.10 - panoramio (1).jpg", "1029 Acropolis of Athens in Greece at night Photo by Giles Laurent.jpg"].map((x) => photo(x)));
  const gid = ok(await ada.db.rpc("create_group", { p_name: "Yol Arkadaşları", p_description: "Yılda en az iki kaçamak sözü verdik." })) as string;
  ok(await ada.db.from("groups").update({ cover_url: ant.url }).eq("id", gid).select());
  const inv = ok(await ada.db.from("group_invites").insert({ group_id: gid }).select().single());
  for (const u of [mert, elif, can]) done(await u.db.rpc("join_group", { p_code: inv.code }));
  const couple = ok(await ada.db.from("parties").insert({ group_id: gid, name: "Yılmazlar", kind: "couple" }).select().single()).id, family = ok(await ada.db.from("parties").insert({ group_id: gid, name: "Kaya ailesi", kind: "family" }).select().single()).id;
  ok(await ada.db.from("travelers").insert([{ group_id: gid, name: "Deniz Kaya", kind: "child", party_id: family }, { group_id: gid, name: "Ege Kaya", kind: "child", party_id: family }]).select());
  for (const [u, p] of [[ada, couple], [mert, couple], [elif, family]] as const) ok(await ada.db.from("travelers").update({ party_id: p }).eq("group_id", gid).eq("user_id", u.id).select());
  const T = ok(await ada.db.from("travelers").select("*").eq("group_id", gid)), id = (n: string) => T.find((t) => t.name.startsWith(n))!.id as string, [A, M, E, C, D, G] = ["Ada", "Mert", "Elif", "Can", "Deniz", "Ege"].map(id), all = [A, M, E, C, D, G], adults = [A, M, E, C];
  const pool = (ids: string[]) => T.filter((t) => ids.includes(t.id)) as { id: string; name: string; party_id: string | null }[];
  const trip = async (p: object) => ok(await ada.db.rpc("create_trip", { p: { group_id: gid, currency: "TRY", travelers: all, ...p } })) as string;
  const spend = async (u: U, trip_id: string, title: string, amount: number, category: string, paid_by: string, spent_on: string, o: { ids?: string[]; mode?: "equal" | "party"; currency?: Currency; rate?: number; payment_id?: string; payee?: string; note?: string; shares?: Share[] } = {}) => {
    const rate = o.rate ?? 1, base = toBase(amount, rate), ids = o.ids ?? all;
    return ok(await u.db.rpc("save_expense", { p: { trip_id, title, amount, category, paid_by, spent_on, currency: o.currency ?? "TRY", rate: rate.toFixed(8), split_mode: o.shares ? "custom" : o.mode ?? "equal", payment_id: o.payment_id, payee: o.payee, note: o.note, shares: o.shares ?? (o.mode === "party" ? splitByParty(base, pool(ids)) : splitEqual(base, ids)) } })) as string;
  };
  const add = async (u: U, table: string, rows: object | object[]) => ok(await u.db.from(table).insert(rows as object[], { defaultToNull: false }).select()) as Record<string, string>[];
  const pdf = async (u: U, trip_id: string, title: string, lines: string[], o: object) => {
    const p = new jsPDF(); p.addFileToVFS("n.ttf", readFileSync("public/fonts/NotoSans-Regular.ttf").toString("base64")); p.addFont("n.ttf", "N", "normal"); p.setFont("N").setFontSize(20).text(title, 20, 30); p.setFontSize(12).text(["ÖRNEK BELGE, gerçek bir bilet ya da rezervasyon değildir.", "", ...lines], 20, 45);
    const body = Buffer.from(p.output("arraybuffer")), did = randomUUID(), path = `${gid}/${did}/file.pdf`;
    await add(u, "documents", { id: did, group_id: gid, trip_id, title, path, mime: "application/pdf", size: body.length, ...o });
    ok(await u.db.storage.from("documents").upload(path, body, { contentType: "application/pdf" }));
    return did;
  };

  // ───── finished trips ─────
  const antalya = await trip({ name: "Antalya yaz kaçamağı", start_date: day(-160), end_date: day(-153), budget: 90000, cover_url: ant.url, cover_credit: ant.credit, destinations: [{ city: "Antalya", country: "Türkiye", country_code: "TR", lat: 36.8841, lng: 30.7056 }] });
  const atina = await trip({ name: "Atina'da uzun hafta sonu", start_date: day(-420), end_date: day(-417), budget: 1600, currency: "EUR", timezone: "Europe/Athens", travelers: adults, cover_url: ath.url, cover_credit: ath.credit, destinations: [{ city: "Atina", country: "Yunanistan", country_code: "GR", lat: 37.9838, lng: 23.7275 }] });
  await add(ada, "places", [{ trip_id: antalya, name: "Kaleiçi", category: "historic", lat: 36.8848, lng: 30.7040, visited: true }, { trip_id: antalya, name: "Düden Şelalesi", category: "nature", lat: 36.9634, lng: 30.7260, visited: true }, { trip_id: antalya, name: "Aspendos Antik Tiyatrosu", category: "historic", lat: 36.9389, lng: 31.1722, visited: true }, { trip_id: atina, name: "Akropolis", category: "historic", lat: 37.9715, lng: 23.7257, visited: true }, { trip_id: atina, name: "Akropolis Müzesi", category: "museum", lat: 37.9685, lng: 23.7285, visited: true }]);
  await add(ada, "activities", [{ trip_id: antalya, day: day(-159), start_time: "10:00", end_time: "12:30", title: "Kaleiçi yürüyüşü", category: "historic", lat: 36.8848, lng: 30.7040 }, { trip_id: antalya, day: day(-157), start_time: "16:00", end_time: "18:00", title: "Aspendos", category: "historic", lat: 36.9389, lng: 31.1722 }, { trip_id: atina, day: day(-419), start_time: "09:00", end_time: "11:30", title: "Akropolis", category: "historic", lat: 37.9715, lng: 23.7257 }]);
  await spend(ada, antalya, "Otel (örnek)", 42000, "lodging", A, day(-160), { mode: "party" }); await spend(can, antalya, "Tekne turu (örnek)", 9600, "activity", C, day(-156)); await spend(elif, antalya, "Akşam yemeği (örnek)", 5400, "food", E, day(-155));
  await spend(mert, atina, "Apart daire (örnek)", 540, "lodging", M, day(-420), { ids: adults, currency: "EUR" }); await spend(can, atina, "Yemekler (örnek)", 310, "food", C, day(-418), { ids: adults, currency: "EUR" });
  for (const [u, r, b] of [[ada, 5, "Aspendos'ta gün batımı unutulmazdı."], [elif, 4, "Çocuklar şelaleyi çok sevdi, bir dahakine daha az araba yolculuğu."]] as const) await add(u, "trip_reviews", { trip_id: antalya, rating: r, body: b });
  await add(can, "trip_reviews", { trip_id: atina, rating: 5, body: "Kısa ama dolu dolu." });
  for (const [t, title, u] of [[antalya, "2023-01-17 Antalya Harbour 2.jpg", ada], [antalya, "Roman Harbour of Antalya - 2014.10 - panoramio (1).jpg", mert], [atina, "1029 Acropolis of Athens in Greece at night Photo by Giles Laurent.jpg", can], [atina, "Attica 06-13 Athens 50 View from Philopappos - Acropolis Hill.jpg", can]] as [string, string, U][]) {
    const p = await photo(title, 1280); if (!p.url) continue;
    const r = await fetch(p.url, { headers: { "User-Agent": "TatilPlanla/1.0 (group trip planner)" } }); if (!r.ok) continue;
    const path = `${t}/${randomUUID()}.jpg`; ok(await u.db.storage.from("memories").upload(path, Buffer.from(await r.arrayBuffer()), { contentType: "image/jpeg" })); await add(u, "memories", { trip_id: t, path, kind: "image", caption: p.credit, taken_on: t === antalya ? day(-158) : day(-419) });
  }

  // ───── running trip: Kapadokya ─────
  const k = await trip({ name: "Kapadokya kış masalı", description: "Balonlar, peribacaları ve bol bol testi kebabı.", start_date: day(-1), end_date: day(3), budget: 120000, cover_url: kap.url, cover_credit: kap.credit, destinations: [{ city: "Göreme", country: "Türkiye", country_code: "TR", lat: 38.6431, lng: 34.8289 }] });
  ok(await ada.db.from("trips").update({ status: "confirmed", emergency_info: "Acil çağrı: 112\nBuluşma noktası: otel lobisi" }).eq("id", k).select());
  const [h] = await add(ada, "hotels", { trip_id: k, name: "Örnek Taş Konak Otel", address: "Göreme, Nevşehir", lat: 38.6418, lng: 34.8312, check_in: day(-1), check_out: day(3), room_type: "2 çift kişilik, 1 aile odası", total_price: 48000, deposit: 16000, reservation_no: "ORNEK-1024", cancellation_policy: "Örnek koşul: girişten 7 gün öncesine kadar ücretsiz iptal", status: "booked" });
  const rooms = await add(ada, "rooms", [{ trip_id: k, hotel_id: h.id, name: "101", room_type: "Çift kişilik", capacity: 2 }, { trip_id: k, hotel_id: h.id, name: "102", room_type: "Aile odası", capacity: 4 }, { trip_id: k, hotel_id: h.id, name: "103", room_type: "Tek kişilik", capacity: 1 }]), rm = (n: string) => rooms.find((r) => r.name === n)!.id;
  await add(ada, "room_guests", [[rm("101"), A], [rm("101"), M], [rm("102"), E], [rm("102"), D], [rm("102"), G], [rm("103"), C]].map(([room_id, traveler_id]) => ({ room_id, traveler_id, trip_id: k })));
  const trans = await add(mert, "transports", [{ trip_id: k, kind: "flight", company: "Örnek Havayolu", ref_no: "OR 2013", reservation_no: "ORNEK1", from_place: "İstanbul (IST)", to_place: "Nevşehir (NAV)", from_lat: 41.2753, from_lng: 28.7519, to_lat: 38.7719, to_lng: 34.5345, depart_at: `${day(-1)}T09:15`, arrive_at: `${day(-1)}T10:40`, price: 21000, baggage: "Kişi başı 20 kg", status: "booked" }, { trip_id: k, kind: "flight", company: "Örnek Havayolu", ref_no: "OR 2016", reservation_no: "ORNEK1", from_place: "Nevşehir (NAV)", to_place: "İstanbul (IST)", from_lat: 38.7719, from_lng: 34.5345, to_lat: 41.2753, to_lng: 28.7519, depart_at: `${day(3)}T19:10`, arrive_at: `${day(3)}T20:35`, price: 0, notes: "Ücret gidiş biletine dahil", status: "booked" }, { trip_id: k, kind: "transfer", company: "Örnek Transfer", from_place: "Nevşehir (NAV)", to_place: "Göreme", from_lat: 38.7719, from_lng: 34.5345, to_lat: 38.6431, to_lng: 34.8289, depart_at: `${day(-1)}T11:00`, price: 2400, status: "booked" }]);
  await add(mert, "transport_passengers", trans.flatMap((x) => all.map((traveler_id) => ({ transport_id: x.id, trip_id: k, traveler_id }))));
  const pl = await add(elif, "places", [{ name: "Göreme Açık Hava Müzesi", category: "museum", lat: 38.6402, lng: 34.8450 }, { name: "Uçhisar Kalesi", category: "historic", lat: 38.6303, lng: 34.8056 }, { name: "Paşabağ", category: "nature", lat: 38.6777, lng: 34.8553 }, { name: "Derinkuyu Yeraltı Şehri", category: "historic", lat: 38.3735, lng: 34.7351 }, { name: "Zelve Açık Hava Müzesi", category: "museum", lat: 38.6706, lng: 34.8636 }].map((x) => ({ trip_id: k, ...x })));
  for (const [u, i] of [[ada, 0], [elif, 0], [can, 2], [mert, 1]] as const) await add(u, "place_favorites", { place_id: pl[i].id, trip_id: k });
  const act = (d: number, start_time: string, end_time: string, title: string, category: string, i: number | null, o: object = {}) => ({ trip_id: k, day: day(d), start_time, end_time, title, category, ...(i === null ? {} : { place_id: pl[i].id, place_name: pl[i].name, lat: pl[i].lat, lng: pl[i].lng }), ...o });
  const acts = [act(-1, "14:00", "16:30", "Göreme'de ilk yürüyüş", "nature", null, { place_name: "Göreme", lat: 38.6431, lng: 34.8289 }), act(0, "08:30", "09:30", "Otelde kahvaltı", "cafe", null, { place_name: "Örnek Taş Konak Otel", lat: 38.6418, lng: 34.8312 }), act(0, "10:00", "12:30", "Göreme Açık Hava Müzesi", "museum", 0, { cost: 600, travel_minutes: 10 }), act(0, "14:30", "16:30", "Uçhisar Kalesi", "historic", 1, { cost: 200, travel_minutes: 15 }), act(0, "20:00", "22:00", "Testi kebabı akşamı", "restaurant", null, { place_name: "Göreme merkez", cost: 900, reservation: "Can adına 6 kişi (örnek)" }), act(1, "05:45", "08:30", "Balonları izleme", "attraction", null, { place_name: "Göreme seyir tepesi", notes: "Kalın giyinin. Uçuşlar hava durumuna bağlı." }), act(1, "10:30", "12:30", "Paşabağ ve peribacaları", "nature", 2, { travel_minutes: 15 }), act(1, "12:00", "14:00", "Çömlek atölyesi", "entertainment", null, { place_name: "Avanos", lat: 38.7150, lng: 34.8467, cost: 350 }), act(2, "10:00", "13:00", "Derinkuyu Yeraltı Şehri", "historic", 3, { cost: 500, travel_minutes: 40 }), act(2, "15:30", "17:30", "Zelve'de gün batımı", "museum", 4, { cost: 300, travel_minutes: 45 }), act(3, "11:00", "13:00", "Hediyelik alışverişi", "shopping", null, { place_name: "Göreme çarşı" })];
  const made = await add(ada, "activities", acts);
  const av = made.find((a) => a.title === "Çömlek atölyesi")!; await add(ada, "activity_participants", [E, D, G].map((traveler_id) => ({ activity_id: av.id, trip_id: k, traveler_id })));
  await add(ada, "activity_notes", { activity_id: made.find((a) => a.title === "Göreme Açık Hava Müzesi")!.id, trip_id: k, body: "Müzekartları yanıma al." });
  const pay = await add(ada, "payments", [{ trip_id: k, title: "Otel kaporası", payee: "Örnek Taş Konak Otel", kind: "deposit", category: "lodging", amount: 16000, due_on: day(-20), responsible_id: A, hotel_id: h.id }, { trip_id: k, title: "Otel kalan ödeme", payee: "Örnek Taş Konak Otel", kind: "balance", category: "lodging", amount: 32000, due_on: day(2), responsible_id: A, hotel_id: h.id }, { trip_id: k, title: "Uçak biletleri", payee: "Örnek Havayolu", kind: "full", category: "transport", amount: 21000, due_on: day(-30), responsible_id: M, transport_id: trans.find((x) => x.ref_no === "OR 2013")!.id }]), pid = (t: string) => pay.find((p) => p.title === t)!.id;
  await spend(ada, k, "Otel kaporası", 16000, "lodging", A, day(-22), { payment_id: pid("Otel kaporası"), mode: "party" }); await spend(ada, k, "Otel ara ödeme", 12000, "lodging", A, day(-3), { payment_id: pid("Otel kalan ödeme"), mode: "party" }); await spend(mert, k, "Uçak biletleri", 21000, "transport", M, day(-32), { payment_id: pid("Uçak biletleri") });
  await spend(can, k, "Havalimanı transferi", 2400, "transport", C, day(-1)); await spend(elif, k, "Market", 1185.5, "shopping", E, day(-1)); await spend(can, k, "Akşam yemeği", 4200, "food", C, day(-1), { shares: [{ traveler_id: A, amount: 900 }, { traveler_id: M, amount: 900 }, { traveler_id: C, amount: 1200 }, { traveler_id: E, amount: round2(1200) }] });
  await spend(elif, k, "Sıcak şarap ve salep", 24, "food", E, day(0), { currency: "EUR", rate: 48.5, ids: adults, note: "Kur örnektir" });
  ok(await ada.db.rpc("save_expense", { p: { trip_id: k, title: "Kendime seramik kase", amount: 750, currency: "TRY", category: "shopping", is_personal: true, spent_on: day(0), shares: [] } }));
  await add(ada, "trip_budgets", [["lodging", 48000], ["transport", 26000], ["food", 24000], ["activity", 14000], ["shopping", 5000]].map(([category, amount]) => ({ trip_id: k, category, amount })));
  const [s1] = await add(can, "settlements", { trip_id: k, from_traveler: C, to_traveler: M, amount: 2000, paid_on: day(-1), note: "Havale (örnek)" }); done(await mert.db.rpc("respond_settlement", { p_id: s1.id, p_accept: true }));
  await add(can, "settlements", { trip_id: k, from_traveler: C, to_traveler: A, amount: 1500, paid_on: day(0), note: "Nakit (örnek)" });
  await pdf(mert, k, "Uçak biletleri", ["OR 2013, İstanbul - Nevşehir", `${day(-1)} 09:15`], { kind: "ticket", visibility: "group", allow_offline: true, transport_id: trans.find((x) => x.ref_no === "OR 2013")!.id });
  await pdf(ada, k, "Otel rezervasyonu", ["Örnek Taş Konak Otel", "Rezervasyon no: ORNEK-1024"], { kind: "hotel", visibility: "group", allow_offline: true, hotel_id: h.id });
  await pdf(ada, k, "Seyahat sigortam", ["Ada Yılmaz", "Yalnızca Ada görebilir."], { kind: "insurance", visibility: "private", expires_on: day(120) });
  await add(ada, "tasks", [{ trip_id: k, title: "Uçak biletleri", kind: "ticket", assignee: mert.id, done: true }, { trip_id: k, title: "Otel kalan ödemesini yap", kind: "payment", assignee: ada.id, due_on: day(2), done: false }, { trip_id: k, title: "Dönüş transferini ayarla", kind: "transfer", assignee: can.id, due_on: day(1), done: false }]);
  await add(ada, "tasks", { trip_id: k, title: "Termal içlik", kind: "packing", scope: "personal" });
  const yarın = ok(await can.db.rpc("create_poll", { p: { group_id: gid, trip_id: k, kind: "restaurant", question: "Son akşam nerede yiyelim?", options: [{ label: "Göreme merkezde" }, { label: "Avanos'ta nehir kenarı" }, { label: "Otelde" }] } })) as string;
  const vote = async (u: U, poll: string, n: number[]) => { const o = ok(await u.db.from("poll_options").select("id,position").eq("poll_id", poll).order("position")); done(await u.db.rpc("cast_vote", { p_poll: poll, p_options: n.map((i) => o[i].id) })); };
  await vote(can, yarın, [1]); await vote(elif, yarın, [1]); await vote(mert, yarın, [0]);

  // ───── upcoming trip: Roma ─────
  const r = await trip({ name: "Roma baharı", description: "İlk hep birlikte yurt dışı tatilimiz.", start_date: day(117), end_date: day(122), budget: 5400, currency: "EUR", timezone: "Europe/Rome", cover_url: rom.url, cover_credit: rom.credit, destinations: [{ city: "Roma", country: "İtalya", country_code: "IT", lat: 41.8933, lng: 12.4829 }] });
  await add(can, "trip_destinations", [{ trip_id: r, city: "Lizbon", country: "Portekiz", country_code: "PT", lat: 38.7078, lng: -9.1366, status: "candidate", est_cost: 950, pros: "Okyanus kenarı", cons: "Uçuş daha uzun", position: 1 }]);
  const hs = await add(ada, "hotels", [{ trip_id: r, name: "Örnek Otel Trastevere", address: "Trastevere, Roma", lat: 41.8885, lng: 12.4705, check_in: day(117), check_out: day(122), room_type: "3 oda", total_price: 1980, deposit: 400, currency: "EUR", cancellation_policy: "Örnek koşul: 14 gün öncesine kadar ücretsiz", cancel_until: day(103) }, { trip_id: r, name: "Örnek Otel Termini", address: "Termini, Roma", lat: 41.9010, lng: 12.5018, check_in: day(117), check_out: day(122), room_type: "3 oda", total_price: 1560, deposit: 0, currency: "EUR", cancellation_policy: "Örnek koşul: iade yok" }]);
  const hp = ok(await ada.db.rpc("create_poll", { p: { group_id: gid, trip_id: r, kind: "hotel", question: "Roma'da hangi otel?", options: hs.map((x) => ({ label: x.name, ref_id: x.id })) } })) as string; await vote(mert, hp, [0]); await vote(elif, hp, [0]); await vote(can, hp, [1]);
  await add(elif, "places", [{ name: "Kolezyum", category: "historic", lat: 41.8902, lng: 12.4922 }, { name: "Trevi Çeşmesi", category: "attraction", lat: 41.9009, lng: 12.4833 }, { name: "Pantheon", category: "historic", lat: 41.8986, lng: 12.4769 }, { name: "Vatikan Müzeleri", category: "museum", lat: 41.9065, lng: 12.4536 }].map((x) => ({ trip_id: r, ...x })));
  await add(elif, "activities", [{ day: day(118), start_time: "09:00", end_time: "12:00", title: "Kolezyum", category: "historic", lat: 41.8902, lng: 12.4922 }, { day: day(118), start_time: "15:00", end_time: "16:00", title: "Trevi Çeşmesi", category: "attraction", lat: 41.9009, lng: 12.4833 }, { day: day(119), start_time: "09:30", end_time: "13:00", title: "Vatikan Müzeleri", category: "museum", lat: 41.9065, lng: 12.4536 }].map((x) => ({ trip_id: r, currency: "EUR", ...x })));
  await add(mert, "transports", { trip_id: r, kind: "flight", from_place: "İstanbul (IST)", to_place: "Roma Fiumicino (FCO)", from_lat: 41.2753, from_lng: 28.7519, to_lat: 41.8003, to_lng: 12.2389, depart_at: `${day(117)}T08:00`, currency: "EUR", status: "planned", notes: "Bilet henüz alınmadı" });
  await add(ada, "payments", { trip_id: r, title: "Uçak biletleri", kind: "full", category: "transport", amount: 1500, currency: "EUR", due_on: day(25), responsible_id: M });
  await add(ada, "trip_budgets", [["lodging", 1980], ["transport", 1700], ["food", 1100], ["activity", 500]].map(([category, amount]) => ({ trip_id: r, category, amount })));
  await add(ada, "tasks", [{ title: "Pasaport ve vize kontrolü", kind: "passport", due_on: day(40) }, { title: "Uçak biletlerini al", kind: "ticket", assignee: mert.id, due_on: day(25) }, { title: "Müze biletlerini ayır", kind: "ticket", assignee: elif.id, due_on: day(90) }].map((x) => ({ trip_id: r, ...x })));

  // ───── group life ─────
  await add(ada, "announcements", { group_id: gid, trip_id: k, title: "Yarın sabah 05.45'te lobide buluşuyoruz", body: "Balonları tepeden izleyeceğiz. Eldiven ve bere unutmayın.", pinned: true });
  for (const [u, b] of [[mert, "Uçak tam zamanında indi"], [elif, "Çocuklar peribacalarına bayıldı"], [can, "Akşam için yer ayırttım, 20.00"], [ada, "Harika, müzeden sonra otelde mola verelim"]] as [U, string][]) await add(u, "messages", { group_id: gid, body: b });
  for (const [u, yes, no] of [[ada, [60, 75], [76, 80]], [mert, [63, 78], []], [elif, [65, 74], [75, 85]], [can, [58, 76], []]] as [U, number[], number[]][]) { const rows = []; for (let i = yes[0]; i <= yes[1]; i++) rows.push({ group_id: gid, day: day(i), status: "yes" }); for (let i = no[0] ?? 1; i <= (no[1] ?? 0); i++) rows.push({ group_id: gid, day: day(i), status: "no" }); await add(u, "availability", rows); }
  done(await admin.rpc("generate_reminders"));
  await admin.from("notifications").update({ dispatched_at: new Date().toISOString() }).is("dispatched_at", null).in("user_id", [ada.id, mert.id, elif.id, can.id]);
  console.log(`Örnek veri hazır. Giriş: ada@${DOMAIN} (yönetici), mert@, elif@ ya da can@${DOMAIN}. Şifre .env.local içindeki DEMO_PASSWORD satırında.`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
