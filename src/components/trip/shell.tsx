"use client";
import { Offline } from "./offline";
import { TripChat } from "./trip-chat";
import { Shopping } from "./shopping";
import { LocationSharer } from "./live-location";
import { ChevronRight, Banknote, Bed, Camera, FileDown, FolderLock, House, LayoutGrid, ListTodo, Map as MapIcon, MapPinned, Plane, Scale, Settings2, Sparkles, Vote, CalendarDays, Compass, MessagesSquare, ShoppingBasket } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { fmtRange, nights } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { TripProvider, useTrip } from "@/lib/trip";
import { useHotels, usePlaces } from "@/lib/trip-data";
import { cn } from "@/lib/utils";
import { Cover } from "../cover";
import { Dock, hubClass, type DockLink } from "../dock";
import { Polls } from "../polls";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";
import { Empty, HeadMeta, Loading } from "../ui/misc";
import { Destinations } from "./destinations";
import { Documents } from "./documents";
import { FinancePage } from "./finance";
import { Hotels } from "./hotels";
import { TripLink } from "./link";
import { Memories } from "./memories";
import { TripHome } from "./overview";
import { Places } from "./places";
import { Program } from "./program";
import { Reports } from "./reports";
import { TripSettings } from "./settings";
import { Tasks } from "./tasks";
import { Transports } from "./transport";
import { Assistant } from "./assistant";

const TripMap = dynamic(() => import("./map").then((m) => m.TripMap), { ssr: false, loading: () => <Loading /> });
type Group = "plan" | "money" | "together" | "tools";
export const GROUP_COLOR: Record<Group, string> = { plan: "#1d4e9e", money: "#b81d65", together: "#0e8f9a", tools: "#d9772f" };
export function useSections() {
  const { t } = useI18n();
  const s = (id: string, label: string, icon: typeof House, group: Group, sub: string) => ({ id, label, icon, group, sub });
  return [
    s("", t("Özet", "Overview"), House, "plan", ""), s("program", t("Program", "Programme"), CalendarDays, "plan", t("Gün gün ne yapacağınız. Sürükleyerek sırayı ve günü değiştirebilirsin.", "What you do, day by day. Drag to change the order or the day.")),
    s("finance", t("Bütçe", "Money"), Banknote, "money", t("Harcamalar, ödemeler ve kimin kime ne kadar borcu olduğu. Gerçek para transferi yapılmaz, yalnızca kayıt tutulur.", "Expenses, payments and who owes whom. No money is moved; this only keeps records.")),
    s("map", t("Harita", "Map"), MapIcon, "plan", t("Otel, mekânlar ve günün rotası tek haritada.", "Hotel, places and the day's route on one map.")),
    s("hotels", t("Oteller", "Hotels"), Bed, "plan", t("Seçenekleri karşılaştırın, rezervasyonu ve odaları kaydedin.", "Compare options, record the booking and rooms.")),
    s("transport", t("Ulaşım", "Transport"), Plane, "plan", t("Uçuş, otobüs, araç ve kim hangi araçta.", "Flights, buses, cars and who rides where.")),
    s("places", t("Mekânlar", "Places"), MapPinned, "plan", t("Gidilecek yerleri keşfedin, listenize ekleyin.", "Discover places and add them to your list.")),
    s("destinations", t("Şehirler", "Destinations"), Scale, "plan", t("Aday şehirleri maliyet ve tarihe göre kıyaslayın.", "Compare candidate cities by cost and dates.")),
    s("chat", t("Sohbet", "Chat"), MessagesSquare, "together", ""), s("shopping", t("Alışveriş listesi", "Shopping list"), ShoppingBasket, "together", ""),
    s("polls", t("Oylamalar", "Polls"), Vote, "together", t("Kararı birlikte verin: otel, şehir, restoran.", "Decide together: hotel, city, restaurant.")),
    s("tasks", t("Yapılacaklar", "Checklist"), ListTodo, "together", t("Ortak ve kişisel hazırlık listesi.", "Shared and personal to-dos.")),
    s("documents", t("Belgeler", "Documents"), FolderLock, "together", ""),
    s("assistant", t("Asistan", "Assistant"), Sparkles, "tools", t("Planınıza ve bütçenize göre öneri alın.", "Suggestions based on your plan and budget.")),
    s("memories", t("Anılar", "Memories"), Camera, "tools", ""), s("reports", t("Paylaş ve indir", "Share and export"), FileDown, "tools", t("Programı ve ödeme raporunu PDF, Excel ya da takvim olarak alın.", "Get the plan and payment report as PDF, Excel or calendar.")),
    s("settings", t("Tatil ayarları", "Trip settings"), Settings2, "tools", t("Tatilin adı, tarihleri, katılımcılar ve bütçe.", "Name, dates, travellers and budget.")),
  ];
}
export function TripPage({ id }: { id: string }) {
  const { t } = useI18n();
  // the map's code is large; fetch it while the phone is idle so the Map tab opens at once
  useEffect(() => { const w = window as Window & { requestIdleCallback?: (f: () => void) => number }, go = () => void import("./map"); if (w.requestIdleCallback) w.requestIdleCallback(go); else setTimeout(go, 1500); }, []);
  return <TripProvider id={id} loading={<Loading />} missing={<Empty icon={Compass} title={t("Tatil bulunamadı", "Trip not found")} body={t("Silinmiş olabilir ya da bu grubun üyesi değilsin.", "It may have been deleted, or you are not in this group.")}><Button asChild><Link href="/app/trips">{t("Tatillerine dön", "Back to your trips")}</Link></Button></Empty>}><Frame /></TripProvider>;
}
function Frame() {
  const { trip, chosen } = useTrip(), { t, l } = useI18n(), path = usePathname(), section = path.split("/")[4] ?? "", sections = useSections(), [more, setMore] = useState(false);
  const now = sections.find((s) => s.id === section) ?? sections[0], main = sections.slice(0, 4);
  const groups = [{ id: "plan" as const, label: t("Planlama", "Planning") }, { id: "money" as const, label: t("Para", "Money") }, { id: "together" as const, label: t("Birlikte", "Together") }, { id: "tools" as const, label: t("Araçlar", "Tools") }];
  const where = [chosen.map((d) => d.city).join(", "), fmtRange(trip.start_date, trip.end_date, l)].filter(Boolean).join(", ");
  return (
    <div className="gap-8 lg:grid lg:grid-cols-[13.5rem_1fr]">
      <nav aria-label={t("Tatil menüsü", "Trip menu")} className="scroll-quiet sticky top-20 -mr-2 hidden max-h-[calc(100dvh-6rem)] self-start overflow-y-auto overscroll-contain pb-8 pr-2 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)] lg:block">
        <TripLink className="group mb-3 flex items-center gap-3 rounded-panel border bg-surface p-2 transition-colors hover:bg-raised"><Cover src={trip.cover_url} className="size-11 shrink-0 rounded-xl" /><span className="min-w-0"><b className="block truncate text-sm font-semibold">{trip.name}</b><span className="block truncate text-[12px] text-muted">{fmtRange(trip.start_date, trip.end_date, l)}</span></span></TripLink>
        {groups.map((g) => <div key={g.id} className="mb-2.5"><p className="mb-0.5 px-3 text-[12px] font-semibold text-muted">{g.label}</p><ul className="grid gap-0.5">{sections.filter((s) => s.group === g.id).map((s) => { const on = s === now; return <li key={s.id}><TripLink to={s.id} aria-current={on ? "page" : undefined} className={cn("relative flex h-9 items-center gap-3 rounded-control px-3 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-ink", on && "bg-primary/10 font-semibold text-primary hover:bg-primary/12 hover:text-primary before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary dark:bg-primary/18")}><s.icon aria-hidden className="size-4.5" />{s.label}</TripLink></li>; })}</ul></div>)}
      </nav>
      <div className="min-w-0">
        {now.id !== "" && (
          <TripLink className="mb-5 flex items-center gap-3 rounded-panel border bg-surface p-2 pr-3 transition-colors hover:bg-raised lg:hidden">
            <Cover src={trip.cover_url} className="size-12 shrink-0 rounded-xl" />
            <span className="min-w-0 flex-1"><b className="block truncate font-semibold">{trip.name}</b><span className="block truncate text-[13px] text-muted">{where}, {t(`${nights(trip.start_date, trip.end_date)} gece`, `${nights(trip.start_date, trip.end_date)} nights`)}</span></span>
            <span className="flex shrink-0 items-center text-sm font-semibold text-primary">{t("Özet", "Overview")}<ChevronRight aria-hidden className="size-4" /></span>
          </TripLink>
        )}
        <Offline />
        <HeadMeta.Provider value={now.id ? { icon: now.icon, color: GROUP_COLOR[now.group], sub: now.sub } : null}><Section id={now.id} /></HeadMeta.Provider>
        <LocationSharer />
      </div>
      <Dock className="lg:hidden" label={t("Tatil alt menüsü", "Trip bottom menu")} link={TripLink as DockLink} items={main.map((s) => ({ to: s.id, label: s.label, icon: s.icon, on: s === now }))}
        hub={<button onClick={() => setMore(true)} aria-haspopup="dialog" className={cn(hubClass, "gap-0.5 text-[11.5px] font-semibold", main.includes(now) ? "bg-surface text-ink dark:bg-raised" : "bg-accent text-accent-fg")}><LayoutGrid className="size-5.5" />{t("Tümü", "More")}</button>} />
      <Modal open={more} onOpenChange={setMore} title={trip.name}>
        <div className="grid gap-4">{groups.map((g) => <section key={g.id}><h3 className="mb-2 text-sm font-semibold text-muted">{g.label}</h3><ul className="grid grid-cols-3 gap-2">{sections.filter((s) => s.group === g.id).map((s) => { const on = s === now; return <li key={s.id}><TripLink to={s.id} onClick={() => setMore(false)} aria-current={on ? "page" : undefined} className={cn("flex h-[5.5rem] flex-col items-center justify-center gap-2 rounded-panel border bg-surface px-1 text-center text-[13px] font-medium leading-tight transition-colors hover:bg-raised", on && "border-primary bg-primary/8 text-primary")}><span aria-hidden className="sticker size-9" style={{ background: GROUP_COLOR[s.group], ["--c" as string]: GROUP_COLOR[s.group] }}><s.icon className="size-4.5" /></span>{s.label}</TripLink></li>; })}</ul></section>)}</div>
        <Button asChild variant="ghost" className="mt-3 w-full"><Link href="/app">{t("Ana sayfaya dön", "Back to home")}</Link></Button>
      </Modal>
    </div>
  );
}
function Section({ id }: { id: string }) {
  switch (id) {
    case "program": return <Program />; case "hotels": return <Hotels />; case "transport": return <Transports />; case "finance": return <FinancePage />; case "places": return <Places />; case "map": return <TripMap />; case "destinations": return <Destinations />;
    case "polls": return <TripPolls />; case "chat": return <TripChat />; case "shopping": return <Shopping />; case "assistant": return <Assistant />; case "documents": return <Documents />; case "tasks": return <Tasks />; case "memories": return <Memories />; case "reports": return <Reports />; case "settings": return <TripSettings />;
    default: return <TripHome />;
  }
}
function TripPolls() {
  const g = useTrip(), hotels = useHotels().rows, places = usePlaces().rows, { money } = useI18n();
  return <Polls g={g} groupId={g.trip.group_id} tripId={g.trip.id} seeds={{
    hotel: hotels.filter((h) => h.status !== "rejected").map((h) => ({ label: h.name, detail: money(h.total_price, h.currency), ref_id: h.id })),
    destination: g.destinations.map((d) => ({ label: `${d.city}, ${d.country}`, detail: d.est_cost ? money(d.est_cost, g.trip.currency) : "", ref_id: d.id })),
    restaurant: places.filter((p) => ["restaurant", "cafe"].includes(p.category)).slice(0, 10).map((p) => ({ label: p.name, detail: p.address, ref_id: p.id })),
    activity: places.filter((p) => !["restaurant", "cafe", "airport"].includes(p.category)).slice(0, 10).map((p) => ({ label: p.name, detail: p.address, ref_id: p.id })),
  }} />;
}

