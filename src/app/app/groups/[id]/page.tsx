"use client";
import { CalendarHeart, Megaphone, MessageCircle, Settings2, Users, Vote } from "lucide-react";
import { useParams } from "next/navigation";
import { useTab } from "@/components/app-shell";
import { Cover } from "@/components/cover";
import { Announcements, Chat } from "@/components/group/talk";
import { AvailabilityCalendar } from "@/components/group/availability";
import { GroupSettings, Members } from "@/components/group/members";
import { Polls } from "@/components/polls";
import { Empty, Loading, Segmented } from "@/components/ui/misc";
import { useI18n } from "@/lib/i18n";
import { useGroup } from "@/lib/me";

const TABS = ["members", "chat", "announcements", "dates", "polls", "settings"] as const;
export default function GroupPage() {
  const { id } = useParams<{ id: string }>(), { t } = useI18n(), g = useGroup(id), [tab, setTab] = useTab(TABS, "members");
  if (g.loading) return <Loading />;
  if (!g.group) return <Empty icon={Users} title={t("Grup bulunamadı", "Group not found")} body={t("Silinmiş olabilir ya da üyesi değilsin.", "It may have been deleted, or you are not a member.")} />;
  return (
    <>
      <Cover src={g.group.cover_url} className="mb-5 flex h-44 items-end rounded-photo p-5 text-white sm:h-56 sm:p-7"><div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-[#0b1629]/80 to-transparent" /><div><h1>{g.group.name}</h1>{g.group.description && <p className="mt-1 max-w-xl opacity-90">{g.group.description}</p>}</div></Cover>
      <Segmented label={t("Grup bölümleri", "Group sections")} className="mb-6" value={tab} onChange={setTab} items={[
        { value: "members", label: <><Users />{t("Üyeler", "Members")}</> }, { value: "chat", label: <><MessageCircle />{t("Sohbet", "Chat")}</> }, { value: "announcements", label: <><Megaphone />{t("Duyurular", "Announcements")}</> },
        { value: "dates", label: <><CalendarHeart />{t("Ortak tarih", "Common dates")}</> }, { value: "polls", label: <><Vote />{t("Oylamalar", "Polls")}</> }, { value: "settings", label: <><Settings2 />{t("Ayarlar", "Settings")}</> }]} />
      {tab === "members" && <Members g={g} />}{tab === "chat" && <Chat g={g} />}{tab === "announcements" && <Announcements g={g} />}{tab === "dates" && <AvailabilityCalendar g={g} />}{tab === "polls" && <Polls g={g} groupId={id} />}{tab === "settings" && <GroupSettings g={g} />}
    </>
  );
}
