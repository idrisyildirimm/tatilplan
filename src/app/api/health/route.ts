export const dynamic = "force-dynamic";
/** For the hosting platform: the server is up. It does not check the database, so a Supabase outage does not restart the app in a loop. */
export const GET = () => Response.json({ ok: true });
