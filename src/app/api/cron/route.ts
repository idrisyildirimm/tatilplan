import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { adminClient, fail } from "@/lib/supabase/server";
import { dispatchNotifications } from "@/lib/channels";
import { eveningDigest } from "@/lib/digest";

/** Creates due reminders and sends everything that is waiting. Call every 10-15 minutes with `Authorization: Bearer $CRON_SECRET`.
 * `?send=1` only sends what is waiting, for a frequent call that delivers new notifications within seconds. */
export async function GET(req: NextRequest) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return fail("forbidden", 403);
  if (req.nextUrl.searchParams.get("send")) return NextResponse.json(await dispatchNotifications());
  const { data, error } = await adminClient().rpc("generate_reminders");
  if (error) return fail(error.message, 500);
  const tomorrow = await eveningDigest().catch((e) => { console.error("[digest]", (e as Error).message); return 0; });
  return NextResponse.json({ reminders: data, tomorrow, ...(await dispatchNotifications()) });
}
