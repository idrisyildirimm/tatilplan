"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { boarding, Ticket } from "@/components/auth/ticket";
import { Button } from "@/components/ui/button";
import { Loading } from "@/components/ui/misc";
import { explain } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { sb } from "@/lib/supabase/client";

interface Preview { group_id: string | null; name: string; description: string; members: number; already_member: boolean }
export default function Join() {
  const { t } = useI18n(), { code } = useParams<{ code: string }>(), router = useRouter();
  const [p, setP] = useState<Preview | null | undefined>();
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false), [left, setLeft] = useState(false);
  useEffect(() => { void (async () => {
    const { data: s } = await sb().auth.getUser();
    setSigned(!!s.user);
    const { data } = await sb().rpc("invite_preview", { p_code: code });
    setP((data as Preview) ?? null);
  })(); }, [code]);
  async function join() {
    setBusy(true);
    const { data, error } = await sb().rpc("join_group", { p_code: code });
    if (error) { toast.error(explain(error.message)); setBusy(false); return; }
    setLeft(true); await boarding(); router.replace(`/app/groups/${data}`);
  }
  const stub = p === undefined ? null : p === null ? <Button asChild size="lg"><Link href="/app">{t("TATİLPLANLA'ya git", "Go to TATİLPLANLA")}</Link></Button>
    : p.already_member ? <Button asChild size="lg"><Link href={`/app/groups/${p.group_id}`}>{t("Grubu aç", "Open the group")}</Link></Button>
      : signed ? <Button size="lg" busy={busy} onClick={join}>{t("Gruba katıl", "Join the group")}</Button>
        : <><Button asChild size="lg"><Link href={`/register?next=/join/${code}`}>{t("Hesap oluştur ve katıl", "Create an account and join")}</Link></Button><Button asChild variant="outline"><Link href={`/login?next=/join/${code}`}>{t("Hesabım var", "I have an account")}</Link></Button></>;
  return (
    <Ticket progress={!p ? 0 : signed ? 0.8 : 0.45} state={left ? "done" : busy ? "busy" : "idle"} stub={<div className="grid gap-2">{stub}</div>}>
      <div className="text-center">
        {p === undefined ? <Loading /> : p === null ? <><h1 className="text-2xl">{t("Bu davet artık geçerli değil", "This invite no longer works")}</h1><p className="mt-2 text-muted">{t("Süresi dolmuş ya da iptal edilmiş olabilir. Grubun yöneticisinden yeni bir bağlantı iste.", "It may have expired or been cancelled. Ask a group admin for a new link.")}</p></>
          : <><h1 className="text-3xl">{p.name}</h1><p className="mt-1 text-muted">{t(`${p.members} üye seni bekliyor`, `${p.members} members are waiting for you`)}</p>{p.description && <p className="mt-4">{p.description}</p>}</>}
      </div>
    </Ticket>
  );
}
