import { Landing } from "@/components/landing";
import { userClient } from "@/lib/supabase/server";
export default async function Home() {
  const { data } = await (await userClient()).auth.getUser();
  return <Landing signedIn={!!data.user} />;
}
