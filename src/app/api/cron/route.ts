import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { adminClient, fail } from "@/lib/supabase/server";
import { dispatchNotifications } from "@/lib/channels";

/** Creates due reminders and sends everything that is waiting. Call every 10-15 minutes with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: NextRequest) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return fail("forbidden", 403);
  const { data, error } = await adminClient().rpc("generate_reminders");
  if (error) return fail(error.message, 500);
  return NextResponse.json({ reminders: data, ...(await dispatchNotifications()) });
}
