import { NextResponse } from "next/server";
import { fail, requireUser } from "@/lib/supabase/server";
import { remote } from "@/lib/remote";

/** European Central Bank reference rates (Frankfurter), as EUR -> currency. */
export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  try {
    const r = await remote<{ date: string; rates: Record<string, number> }>("https://api.frankfurter.dev/v1/latest?base=EUR&symbols=TRY,USD,GBP", 3600 * 6);
    return NextResponse.json({ date: r.date, rates: { EUR: 1, ...r.rates } });
  } catch (e) { return fail((e as Error).message, 502); }
}
