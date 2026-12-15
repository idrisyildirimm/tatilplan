import { Anchor, Banknote, Bed, BookUser, Building2, Bus, Camera, Car, CarTaxiFront, Coffee, FerrisWheel, FileText, Fuel, Landmark, Luggage, MapPin, MoreHorizontal, Mountain, Music, PartyPopper, Plane, Receipt, ShieldCheck, ShoppingBag, ShoppingCart, Stamp, Ticket, Train, Umbrella, Utensils, type LucideIcon } from "lucide-react";
import type { Locale } from "./i18n";
import type { DocKind, Notification, PollKind, TaskKind, TransportKind } from "./types";
import { fmtMoney } from "./money";
import { fmt } from "./dates";

type L = { tr: string; en: string; icon: LucideIcon };
const x = (tr: string, en: string, icon: LucideIcon): L => ({ tr, en, icon });

export const EXPENSE_CATS: Record<string, L> = {
  lodging: x("Konaklama", "Lodging", Bed), transport: x("Ulaşım", "Transport", Plane), food: x("Yeme içme", "Food and drink", Utensils), market: x("Market", "Groceries", ShoppingCart),
  fuel: x("Yakıt", "Fuel", Fuel), taxi: x("Taksi", "Taxi", CarTaxiFront), activity: x("Aktivite", "Activities", Ticket), shopping: x("Alışveriş", "Shopping", ShoppingBag), other: x("Diğer", "Other", MoreHorizontal),
};
export const PLACE_CATS: Record<string, L> = {
  restaurant: x("Restoran", "Restaurant", Utensils), cafe: x("Kafe", "Café", Coffee), beach: x("Plaj ve beach club", "Beach and beach club", Umbrella), nightlife: x("Gece hayatı", "Nightlife", Music), museum: x("Müze", "Museum", Building2),
  historic: x("Tarihi yer", "Historic site", Landmark), shopping: x("Alışveriş", "Shopping", ShoppingBag), nature: x("Doğa", "Nature", Mountain), attraction: x("Turistik yer", "Attraction", Camera), entertainment: x("Eğlence", "Entertainment", FerrisWheel), airport: x("Havalimanı", "Airport", Plane), other: x("Diğer", "Other", MapPin),
};
export const TRANSPORTS: Record<TransportKind, L> = {
  flight: x("Uçak", "Flight", Plane), bus: x("Otobüs", "Bus", Bus), train: x("Tren", "Train", Train), ferry: x("Feribot", "Ferry", Anchor), car: x("Özel araç", "Own car", Car), rental: x("Araç kiralama", "Car rental", Car), taxi: x("Taksi", "Taxi", CarTaxiFront), transfer: x("Transfer", "Transfer", Bus),
};
export const DOC_KINDS: Record<DocKind, L> = {
  ticket: x("Bilet", "Ticket", Ticket), hotel: x("Otel rezervasyonu", "Hotel booking", Bed), invoice: x("Fatura", "Invoice", FileText), receipt: x("Dekont", "Receipt", Receipt), visa: x("Vize", "Visa", Stamp), passport: x("Pasaport", "Passport", BookUser), insurance: x("Seyahat sigortası", "Travel insurance", ShieldCheck), other: x("Diğer", "Other", FileText),
};
export const TASK_KINDS: Record<TaskKind, L> = {
  ticket: x("Bilet", "Ticket", Plane), hotel: x("Otel", "Hotel", Bed), payment: x("Ödeme", "Payment", Banknote), passport: x("Pasaport ve vize", "Passport and visa", BookUser), packing: x("Valiz", "Packing", Luggage), car: x("Araç kiralama", "Car rental", Car), transfer: x("Transfer", "Transfer", Bus), restaurant: x("Restoran", "Restaurant", Utensils), insurance: x("Sigorta", "Insurance", ShieldCheck), other: x("Diğer", "Other", MoreHorizontal),
};
export const POLL_KINDS: Record<PollKind, L> = {
  destination: x("Ülke ve şehir", "Destination", MapPin), hotel: x("Otel", "Hotel", Bed), date: x("Tarih", "Dates", FileText), budget: x("Bütçe", "Budget", Banknote), restaurant: x("Restoran", "Restaurant", Utensils), activity: x("Aktivite", "Activity", PartyPopper), custom: x("Özel anket", "Custom", MoreHorizontal),
};
export const PAYMENT_KINDS = { full: { tr: "Tek ödeme", en: "Single payment" }, deposit: { tr: "Kapora", en: "Deposit" }, installment: { tr: "Taksit", en: "Instalment" }, balance: { tr: "Kalan ödeme", en: "Balance" } };
export const options = (m: Record<string, { tr: string; en: string }>, l: Locale) => Object.entries(m).map(([value, v]) => ({ value, label: v[l] }));

/** One place turns a stored notification into text, for the app, e-mail, push and WhatsApp. */
export function notificationText(n: Pick<Notification, "type" | "data">, l: Locale): { title: string; body: string } {
  const d = n.data as Record<string, string>, T = (a: string, b: string) => (l === "tr" ? a : b);
  const m = () => fmtMoney(Number(d.amount), d.currency, l);
  const days = Number(d.days);
  switch (n.type) {
    case "announcement": return { title: T("Yeni duyuru", "New announcement"), body: d.title };
    case "poll": return { title: T("Yeni oylama", "New poll"), body: d.title };
    case "trip_new": return { title: T("Yeni tatil planı", "New trip"), body: d.title };
    case "trip_changed": return { title: T("Tatil güncellendi", "Trip updated"), body: T(`${d.title} tatilinin tarihi ya da durumu değişti.`, `The dates or status of ${d.title} changed.`) };
    case "trip_soon": return { title: days === 0 ? T("Tatil başlıyor!", "The trip starts today!") : T(`Tatile ${days} gün kaldı`, `${days} ${days === 1 ? "day" : "days"} to go`), body: d.title };
    case "program": return { title: T("Program değişti", "Programme changed"), body: d.title };
    case "docs_missing": return { title: T("Eksik belge var", "Documents missing"), body: T(`${d.title}: onaylı bir rezervasyonun belgesi yüklenmemiş.`, `${d.title}: a confirmed booking has no document yet.`) };
    case "payment_due": return { title: days === 0 ? T("Ödeme bugün", "Payment due today") : T(`Ödemeye ${days} gün`, `Payment due in ${days} ${days === 1 ? "day" : "days"}`), body: `${d.title}: ${m()}` };
    case "payment_overdue": return { title: T(`Ödeme ${days} gün gecikti`, `Payment ${days} ${days === 1 ? "day" : "days"} overdue`), body: `${d.title}: ${m()}` };
    case "transport": return { title: T("Yolculuk yaklaşıyor", "Departure coming up"), body: `${TRANSPORTS[d.kind as TransportKind]?.[l] ?? ""}: ${d.from} – ${d.to}, ${fmt(d.at, "d MMM HH:mm", l)}` };
    case "hotel": return { title: T("Otele giriş yaklaşıyor", "Hotel check-in coming up"), body: `${d.title}, ${fmt(d.on, "d MMMM", l)}` };
    case "activity": return { title: T(`Saat ${d.at}`, `At ${d.at}`), body: d.title };
    case "settlement": return { title: T("Ödeme onayı bekleniyor", "Confirm a payment"), body: T(`${d.name} sana ${m()} ödediğini bildirdi.`, `${d.name} says they paid you ${m()}.`) };
    case "settlement_confirmed": return { title: T("Ödemen onaylandı", "Payment confirmed"), body: T(`${d.name}, ${m()} tutarındaki ödemeyi onayladı.`, `${d.name} confirmed your payment of ${m()}.`) };
    case "settlement_rejected": return { title: T("Ödemen onaylanmadı", "Payment not confirmed"), body: T(`${d.name}, ${m()} tutarındaki ödemeyi almadığını belirtti.`, `${d.name} did not receive your payment of ${m()}.`) };
    case "task": return { title: T("Sana görev atandı", "Task assigned to you"), body: d.title };
    case "member_added": return { title: T("Bir gruba eklendin", "You were added to a group"), body: T(`${d.name} seni ${d.title} grubuna ekledi.`, `${d.name} added you to ${d.title}.`) };
    case "member_removed": return { title: T("Bir gruptan çıkarıldın", "You were removed from a group"), body: T(`${d.name} seni ${d.title} grubundan çıkardı.`, `${d.name} removed you from ${d.title}.`) };
    case "member_joined": return { title: T("Gruba yeni biri katıldı", "Someone joined your group"), body: T(`${d.name}, ${d.title} grubuna katıldı.`, `${d.name} joined ${d.title}.`) };
    case "member_left": return { title: T("Gruptan biri ayrıldı", "Someone left your group"), body: String(d.removed) === "true" ? T(`${d.name}, ${d.title} grubundan çıkarıldı.`, `${d.name} was removed from ${d.title}.`) : T(`${d.name}, ${d.title} grubundan ayrıldı.`, `${d.name} left ${d.title}.`) };
    case "tomorrow": {
      const x = n.data as unknown as { title: string; count: number; first: { title: string; at: string | null } | null; depart: { kind: string; from: string; to: string; at: string | null } | null; hotel: string | null; weather: { max: number; min: number; rain: number | null } | null };
      const bits = [
        x.depart && T(`${x.depart.at ? `${x.depart.at} ` : ""}${TRANSPORTS[x.depart.kind as TransportKind]?.tr ?? "Yolculuk"}: ${x.depart.from} – ${x.depart.to}`, `${x.depart.at ? `${x.depart.at} ` : ""}${TRANSPORTS[x.depart.kind as TransportKind]?.en ?? "Departure"}: ${x.depart.from} – ${x.depart.to}`),
        x.hotel && T(`Otele giriş: ${x.hotel}`, `Check-in: ${x.hotel}`),
        x.count ? (x.first ? T(`${x.count} plan, ilki ${x.first.at ? `${x.first.at} ` : ""}${x.first.title}`, `${x.count} ${x.count === 1 ? "plan" : "plans"}, first ${x.first.at ? `${x.first.at} ` : ""}${x.first.title}`) : "") : T("Programda plan yok, serbest gün.", "Nothing planned: a free day."),
        x.weather && T(`Hava ${x.weather.max}°/${x.weather.min}°${x.weather.rain !== null ? `, yağış %${x.weather.rain}` : ""}`, `Weather ${x.weather.max}°/${x.weather.min}°${x.weather.rain !== null ? `, ${x.weather.rain}% rain` : ""}`),
      ].filter(Boolean);
      return { title: T(`Yarın: ${x.title}`, `Tomorrow: ${x.title}`), body: bits.join(". ") };
    }
    case "chat": return { title: T(`${d.name} · ${d.title}`, `${d.name} · ${d.title}`), body: d.ref ? `↪ ${d.ref}: ${d.body}` : d.body };
    case "broadcast": return { title: d.title, body: d.body ?? "" };
    default: return { title: "TATİLPLANLA", body: d.title ?? "" };
  }
}
