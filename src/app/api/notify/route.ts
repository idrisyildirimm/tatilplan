import { after, NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { getSecrets } from "@/lib/secrets";
import { dispatchNotifications } from "@/lib/channels";

/** The app calls this right after something notable happened, so e-mail and push do not wait for the next cron run. */
export async function POST() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  after(() => dispatchNotifications().catch((e) => console.error("[notify]", e.message)));
  return NextResponse.json({ ok: true });
}
/** Public VAPID key for subscribing this browser. */
export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  return NextResponse.json({ key: (await getSecrets("VAPID_PUBLIC_KEY")).VAPID_PUBLIC_KEY ?? null });
}
