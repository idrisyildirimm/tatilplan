/** One cookie name for browser and server, so the session survives whatever address the app is opened from. */
export const cookieOptions = { name: "tripcrew-auth" };
const local = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/;

/** Through `npm run tunnel` a local Supabase is reached on the address of the page itself. */
export function browserSupabaseUrl() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  return typeof window !== "undefined" && local.test(url) && !local.test(location.origin) ? location.origin : url;
}
/** Public files keep the address they were uploaded from. Point them at the address in use now. */
export const media = (src?: string | null) => src?.replace(/^https?:\/\/[^/]+(?=\/storage\/v1\/object\/public\/(avatars|covers)\/)/, browserSupabaseUrl());
