"use client";
import { Offline } from "./offline";
import { TripChat } from "./trip-chat";
import { Shopping } from "./shopping";
import { LocationSharer } from "./live-location";
import { Banknote, Bed, Camera, FileDown, FolderLock, House, LayoutGrid, ListTodo, Map as MapIcon, MapPinned, Plane, Scale, Settings2, Sparkles, Vote, CalendarDays, Compass, MessagesSquare, ShoppingBasket } from "lucide-react";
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
import { Empty, Loading } from "../ui/misc";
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
export function useSections() {
  const { t } = useI18n();
  return [
    { id: "", label: t("Özet", "Overview"), icon: House }, { id: "program", label: t("Program", "Programme"), icon: CalendarDays }, { id: "finance", label: t("Bütçe", "Money"), icon: Banknote }, { id: "map", label: t("Harita", "Map"), icon: MapIcon },
    { id: "hotels", label: t("Oteller", "Hotels"), icon: Bed }, { id: "transport", label: t("Ulaşım", "Transport"), icon: Plane }, { id: "places", label: t("Mekânlar", "Places"), icon: MapPinned }, { id: "destinations", label: t("Şehirler", "Destinations"), icon: Scale },
    { id: "chat", label: t("Sohbet", "Chat"), icon: MessagesSquare }, { id: "shopping", label: t("Alışveriş listesi", "Shopping list"), icon: ShoppingBasket }, { id: "polls", label: t("Oylamalar", "Polls"), icon: Vote }, { id: "tasks", label: t("Yapılacaklar", "Checklist"), icon: ListTodo }, { id: "documents", label: t("Belgeler", "Documents"), icon: FolderLock }, { id: "assistant", label: t("Asistan", "Assistant"), icon: Sparkles },
    { id: "memories", label: t("Anılar", "Memories"), icon: Camera }, { id: "reports", label: t("Paylaş ve indir", "Share and export"), icon: FileDown }, { id: "settings", label: t("Tatil ayarları", "Trip settings"), icon: Settings2 },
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
  return (
    <div className="gap-8 lg:grid lg:grid-cols-[12.5rem_1fr]">
      <nav aria-label={t("Tatil menüsü", "Trip menu")} className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] self-start overflow-y-auto lg:block"><ul className="grid gap-0.5">{sections.map((s) => <li key={s.id}><TripLink to={s.id} aria-current={s === now ? "page" : undefined} className={cn("flex h-10 items-center gap-3 rounded-control px-3 text-sm font-medium text-muted hover:bg-raised hover:text-ink", s === now && "bg-primary text-primary-fg hover:bg-primary hover:text-primary-fg")}><s.icon className="size-4.5" />{s.label}</TripLink></li>)}</ul></nav>
      <div className="min-w-0">
        {now.id !== "" && (
          <TripLink className="mb-5 block"><Cover src={trip.cover_url} className="flex h-24 items-end rounded-panel p-4 text-white"><div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-[#0b1629]/85 to-[#0b1629]/25" /><div className="min-w-0"><p className="truncate font-display text-xl font-bold leading-tight">{trip.name}</p><p className="truncate text-sm opacity-90">{[chosen.map((d) => d.city).join(", "), fmtRange(trip.start_date, trip.end_date, l), t(`${nights(trip.start_date, trip.end_date)} gece`, `${nights(trip.start_date, trip.end_date)} nights`)].filter(Boolean).join(", ")}</p></div></Cover></TripLink>
        )}
        <Offline />
        <Section id={now.id} />
        <LocationSharer />
      </div>
      <Dock className="lg:hidden" label={t("Tatil alt menüsü", "Trip bottom menu")} link={TripLink as DockLink} items={main.map((s) => ({ to: s.id, label: s.label, icon: s.icon, on: s === now }))}
        hub={<button onClick={() => setMore(true)} aria-haspopup="dialog" className={cn(hubClass, "gap-0.5 text-[11.5px] font-semibold", main.includes(now) ? "bg-surface text-ink dark:bg-raised" : "bg-accent text-accent-fg")}><LayoutGrid className="size-5.5" />{t("Tümü", "More")}</button>} />
      <Modal open={more} onOpenChange={setMore} title={trip.name}><ul className="grid grid-cols-3 gap-2">{sections.map((s) => <li key={s.id}><TripLink to={s.id} onClick={() => setMore(false)} className={cn("flex h-24 flex-col items-center justify-center gap-2 rounded-panel border px-1 text-center text-sm font-medium", s === now && "border-primary text-primary")}><s.icon className="size-6" />{s.label}</TripLink></li>)}</ul><Button asChild variant="ghost" className="mt-3 w-full"><Link href="/app">{t("Ana sayfaya dön", "Back to home")}</Link></Button></Modal>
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

