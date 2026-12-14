"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { clearLocalData, useTable } from "./data";
import { useI18n } from "./i18n";
import { sb } from "./supabase/client";
import type { Announcement, Group, Member, Party, Profile, Traveler, Trip } from "./types";

interface Me { uid: string; email: string; profile: Profile | undefined; signOut: () => Promise<void> }
const Ctx = createContext<Me | null>(null);
export const useMe = () => useContext(Ctx)!;

export function MeProvider({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const router = useRouter(), { setLocale } = useI18n();
  const [u, setU] = useState<{ id: string; email: string } | null>(null);
  useEffect(() => {
    const { data } = sb().auth.onAuthStateChange((event, s) => {
      if (s?.user) {
        if (localStorage.getItem("tc:uid") !== s.user.id) { void clearLocalData(); localStorage.setItem("tc:uid", s.user.id); }
        sb().realtime.setAuth(s.access_token);
        setU((o) => (o?.id === s.user.id ? o : { id: s.user.id, email: s.user.email ?? "" }));
      } else if (event === "SIGNED_OUT" || event === "INITIAL_SESSION") { setU(null); router.replace("/login"); }
    });
    return () => data.subscription.unsubscribe();
  }, [router]);
  const { rows } = useTable<Profile>("profiles", { id: u?.id });
  const profile = rows[0];
  useEffect(() => { if (profile && !document.cookie.includes("tc-locale=")) setLocale(profile.locale); }, [profile, setLocale]);
  const v = useMemo(() => (u ? { uid: u.id, email: u.email, profile, signOut: async () => { await clearLocalData(); await sb().auth.signOut(); } } : null), [u, profile]);
  return v ? <Ctx.Provider value={v}>{children}</Ctx.Provider> : <>{fallback}</>;
}

export function useGroup(gid: string | undefined) {
  const { uid } = useMe();
  const g = useTable<Group>("groups", { id: gid });
  const { rows: members } = useTable<Member>("group_members", { group_id: gid }, { select: "*, profiles(id,full_name,avatar_url,phone,preferences,emergency_name,emergency_phone)", order: "joined_at", also: ["profiles"] });
  const { rows: travelers } = useTable<Traveler>("travelers", { group_id: gid }, { order: "created_at" });
  const { rows: parties } = useTable<Party>("parties", { group_id: gid }, { order: "created_at" });
  return useMemo(() => {
    const person = new Map(members.map((m) => [m.user_id, m.profiles]));
    const trav = new Map(travelers.map((t) => [t.id, t]));
    const mine = travelers.find((t) => t.user_id === uid);
    return {
      group: g.rows[0], loading: g.loading, missing: !g.loading && !g.rows[0], members, travelers, parties, myTraveler: mine,
      isAdmin: members.some((m) => m.user_id === uid && m.role === "admin"),
      userName: (id: string | null | undefined) => (id && (person.get(id)?.full_name || travelers.find((t) => t.user_id === id)?.name)) || "?",
      avatar: (id: string | null | undefined) => (id ? person.get(id)?.avatar_url ?? null : null),
      travelerName: (id: string | null | undefined) => (id && trav.get(id)?.name) || "?",
      travelerAvatar: (id: string | null | undefined) => { const x = id ? trav.get(id)?.user_id : null; return x ? person.get(x)?.avatar_url ?? null : null; },
    };
  }, [g.rows, g.loading, members, travelers, parties, uid]);
}
export type GroupInfo = ReturnType<typeof useGroup>;
export const useTrips = () => useTable<Trip>("trips", {}, { order: "start_date" });
export const useGroups = () => useTable<Group>("groups", {}, { order: "created_at" });
export const useAnnouncements = (limit = 20) => useTable<Announcement>("announcements", {}, { order: "created_at", desc: true, limit });
