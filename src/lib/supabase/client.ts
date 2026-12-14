"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { browserSupabaseUrl, cookieOptions } from "./shared";

let client: SupabaseClient | undefined;
export const sb = () => (client ??= createBrowserClient(browserSupabaseUrl(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { cookieOptions }));
export const publicUrl = (bucket: "avatars" | "covers", path: string) => sb().storage.from(bucket).getPublicUrl(path).data.publicUrl;
