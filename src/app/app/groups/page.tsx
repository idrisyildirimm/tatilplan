"use client";
import { Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useOpenParam } from "@/components/app-shell";
import { Cover } from "@/components/cover";
import { EntityForm } from "@/components/entity-form";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Empty, Loading, People } from "@/components/ui/misc";
import { explain, invalidate } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useGroup, useGroups } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import type { Group } from "@/lib/types";
import { toast } from "sonner";

export default function Groups() {
  const { t } = useI18n(), { rows, loading } = useGroups(), [open, setOpen] = useState(false), router = useRouter();
  useOpenParam("new", () => setOpen(true));
  const create = <Button onClick={() => setOpen(true)}>{t("Grup kur", "Create a group")}</Button>;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><h1>{t("Gruplar", "Groups")}</h1>{rows.length > 0 && create}</div>
      {loading ? <Loading /> : !rows.length ? <Empty icon={Users} title={t("Henüz bir grubun yok", "You have no group yet")} body={t("Bir grup kur ve arkadaşlarını bağlantıyla davet et. Davet aldıysan gelen bağlantıyı aç.", "Create a group and invite friends with a link. If you were invited, open that link.")}>{create}</Empty>
        : <ul className="grid gap-4 sm:grid-cols-2">{rows.map((g) => <Card key={g.id} g={g} />)}</ul>}
      <Modal open={open} onOpenChange={setOpen} title={t("Yeni grup", "New group")}>
        <EntityForm submit={t("Grubu kur", "Create group")} fields={[{ name: "name", label: t("Grup adı", "Group name"), type: "text", required: true, max: 80, placeholder: t("Yaz Ekibi", "Summer Crew") }, { name: "description", label: t("Açıklama", "Description"), type: "textarea", max: 500 }]}
          onSubmit={async (v) => { const { data, error } = await sb().rpc("create_group", { p_name: v.name, p_description: v.description }); if (error) { toast.error(explain(error.message)); return; } await invalidate("groups"); router.push(`/app/groups/${data}`); }} />
      </Modal>
    </>
  );
}
function Card({ g }: { g: Group }) {
  const { t } = useI18n(), { members } = useGroup(g.id);
  return <li><Link href={`/app/groups/${g.id}`} className="block overflow-hidden rounded-panel border bg-surface"><Cover src={g.cover_url} className="h-32" /><div className="flex items-center justify-between gap-3 p-4"><div className="min-w-0"><h2 className="truncate text-lg">{g.name}</h2><p className="truncate text-sm text-muted">{g.description || t(`${members.length} üye`, `${members.length} members`)}</p></div><People people={members.map((m) => ({ name: m.profiles?.full_name ?? "?", src: m.profiles?.avatar_url }))} max={4} /></div></Link></li>;
}
