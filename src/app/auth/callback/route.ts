import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { userClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/origin";
import { safePath } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams, next = safePath(p.get("next")), db = await userClient();
  const code = p.get("code"), hash = p.get("token_hash"), type = p.get("type");
  const { error } = code ? await db.auth.exchangeCodeForSession(code) : hash && type ? await db.auth.verifyOtp({ token_hash: hash, type: type as EmailOtpType }) : { error: true };
  return NextResponse.redirect(new URL(error ? "/login?error=link" : next, siteOrigin()));
}
