"use client";
import { Bell, CalendarSearch, Compass, Home, LogOut, Plane, Plus, Receipt, Settings2, Shield, User, Users, WifiOff } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTable } from "@/lib/data";
import { phase } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { flushOutbox } from "@/lib/outbox";
import { MeProvider, useGroups, useMe, useTrips } from "@/lib/me";
import type { Notification } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Logo, Mark } from "./brand";
import { BloomMenu, Dock, type BloomAction } from "./dock";
import { InstallPrompt } from "./install-prompt";
import { PushPrompt } from "./push-prompt";
import { ThemeSwitch } from "./switches";
import { Button } from "./ui/button";
import { Avatar, Menu } from "./ui/misc";

export function AppShell({ children }: { children: React.ReactNode }) {
  return <MeProvider fallback={<div className="grid min-h-dvh place-items-center"><Mark className="size-14 animate-pulse" /></div>}><Frame>{children}</Frame></MeProvider>;
}
export const useOnline = () => useSyncExternalStore((f) => { addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; }, () => navigator.onLine, () => true);

function Frame({ children }: { children: React.ReactNode }) {
  const { t } = useI18n(), { uid, email, profile, signOut } = useMe(), path = usePathname(), router = useRouter(), online = useOnline();
  useEffect(() => { if (online) void flushOutbox(); }, [online]);
  const { rows: unread } = useTable<Notification>("notifications", { user_id: uid, read_at: null }, { limit: 50 });
  const { rows: settings } = useTable<{ key: string; value: unknown }>("app_settings", {});
  const notice = settings.find((s) => s.key === "maintenance_message")?.value;
  const inTrip = /^\/app\/trips\/(?!new)[^/]+/.test(path);
  const nav = [
    { href: "/app", label: t("Ana sayfa", "Home"), icon: Home, on: path === "/app" },
    { href: "/app/trips", label: t("Tatiller", "Trips"), icon: Compass, on: path.startsWith("/app/trips") || path.startsWith("/app/archive") },
    { href: "/app/groups", label: t("Gruplar", "Groups"), icon: Users, on: path.startsWith("/app/groups") },
  ];
  // what can be added depends on what exists: expenses need a trip, finding dates needs a group
  const { rows: trips } = useTrips(), { rows: groups } = useGroups(), near = trips.find((x) => phase(x) === "active") ?? trips.find((x) => phase(x) === "upcoming");
  const add: [BloomAction, BloomAction, BloomAction] = [
    { href: "/app/trips/new", label: t("Yeni tatil", "New trip"), icon: Plane },
    { href: "/app/groups?new=1", label: t("Yeni grup", "New group"), icon: Users },
    near ? { href: `/app/trips/${near.id}/finance?add=1`, label: t("Harcama ekle", "Add expense"), icon: Receipt } : groups[0] ? { href: `/app/groups/${groups[0].id}?tab=dates`, label: t("Ortak tarih", "Find dates"), icon: CalendarSearch } : { href: "/app/trips", label: t("Tatiller", "Trips"), icon: Compass },
  ];
  const bell = (
    <Link href="/app/notifications" aria-label={unread.length ? t(`Bildirimler, ${unread.length} okunmamış`, `Notifications, ${unread.length} unread`) : t("Bildirimler", "Notifications")} className="relative grid size-10 shrink-0 place-items-center rounded-control hover:bg-raised">
      <Bell className="size-5" />{unread.length > 0 && <span className="num absolute right-1 top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-fg">{unread.length > 9 ? "9+" : unread.length}</span>}
    </Link>
  );
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">{t("İçeriğe geç", "Skip to content")}</a>
      <header className="app-bar sticky top-0 z-30 border-b bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-6xl items-center gap-1 px-4 sm:gap-2">
          <Link href="/app" className="mr-auto md:mr-5"><Logo /></Link>
          <nav aria-label={t("Ana menü", "Main menu")} className="hidden gap-1 md:flex">{nav.map((n) => <Link key={n.href} href={n.href} prefetch aria-current={n.on ? "page" : undefined} className={cn("rounded-control px-3.5 py-2 text-sm font-semibold text-muted hover:text-ink", n.on && "bg-raised text-ink")}>{n.label}</Link>)}</nav>
          <span className="hidden flex-1 md:block" />
          <Button asChild size="sm" className="mr-1 hidden md:inline-flex"><Link href="/app/trips/new"><Plus />{t("Yeni tatil", "New trip")}</Link></Button>
          <ThemeSwitch />{bell}
          <Menu label={t("Hesap menüsü", "Account menu")} actions={[
            { label: t("Profil ve ayarlar", "Profile and settings"), icon: Settings2, onSelect: () => router.push("/app/profile") },
            profile?.is_platform_admin && { label: t("Yönetim paneli", "Admin panel"), icon: Shield, onSelect: () => router.push("/app/admin") },
            { label: t("Çıkış yap", "Sign out"), icon: LogOut, onSelect: () => void signOut(), danger: true },
          ]}><button className="relative ml-1 shrink-0 rounded-full"><span className="sr-only">{t("Hesap menüsü", "Account menu")}</span><span aria-hidden><Avatar name={profile?.full_name || email} src={profile?.avatar_url} /></span></button></Menu>
        </div>
      </header>
      {!online && <p role="status" className="flex items-center justify-center gap-2 bg-ink px-4 py-2 text-center text-sm text-bg"><WifiOff className="size-4" />{t("Çevrimdışısın. Cihazına kaydedilen son bilgileri görüyorsun.", "You are offline. This is the last saved information.")}</p>}
      {typeof notice === "string" && notice && <p role="status" className="bg-sun px-4 py-2 text-center text-sm font-medium text-[#12213a]">{notice}</p>}
      <main id="main" className={cn("page-in mx-auto max-w-6xl px-4 pb-32 pt-5 md:pb-16")}><PushPrompt /><InstallPrompt />{children}</main>
      {!inTrip && <Dock className="md:hidden" label={t("Alt menü", "Bottom menu")} items={[...nav.map((n) => ({ to: n.href, label: n.label, icon: n.icon, on: n.on })), { to: "/app/profile", label: t("Profil", "Profile"), icon: User, on: path.startsWith("/app/profile") }]} hub={<BloomMenu actions={add} />} />}
    </>
  );
}
/** Runs `go` once when the page is opened with `?key=1` (the phone's plus button), then clears the parameter. */
export function useOpenParam(key: string, go: () => void) {
  const has = useSearchParams().has(key);
  useEffect(() => { if (!has) return; const u = new URL(location.href); u.searchParams.delete(key); history.replaceState(null, "", u); /* null state lets Next see the change, so the same link works again */ setTimeout(go, 280); /* after the plus menu has closed, so only one dialog owns the keyboard */ }, [has]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** Tab state kept in ?tab= so links and the back button work. */
export function useTab<T extends string>(all: readonly T[], initial: T): [T, (v: T) => void] {
  const [tab, set] = useState<T>(initial);
  useEffect(() => { const f = () => { const q = new URLSearchParams(location.search).get("tab") as T; set(all.includes(q) ? q : initial); }; f(); addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [tab, (v) => { set(v); const u = new URL(location.href); u.searchParams.set("tab", v); history.replaceState(history.state, "", u); }];
}
