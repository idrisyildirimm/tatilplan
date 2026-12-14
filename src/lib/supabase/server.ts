import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { cookieOptions } from "./shared";

/** Acts as the signed-in user: RLS applies. */
export async function userClient() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* read-only context; proxy.ts refreshes */ } },
    },
  });
}

/** Bypasses RLS. Only use after authorising the caller. */
export function adminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function requireUser() {
  const db = await userClient();
  const { data } = await db.auth.getUser();
  if (!data.user) return { error: fail("unauthenticated", 401) } as const;
  const { data: profile } = await db.from("profiles").select("*").eq("id", data.user.id).single();
  if (!profile || profile.is_suspended) return { error: fail("suspended", 403) } as const;
  return { db, user: data.user, profile } as const;
}

export async function requirePlatformAdmin() {
  const r = await requireUser();
  if (r.error) return { error: r.error } as const;
  if (!r.profile.is_platform_admin) return { error: fail("forbidden", 403) } as const;
  return { ...r, admin: adminClient() } as const;
}
