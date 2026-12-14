import { createClient } from "@supabase/supabase-js";
try { process.loadEnvFile(".env.local"); } catch { /* variables may already be set by the host */ }
export const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
