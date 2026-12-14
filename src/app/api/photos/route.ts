import { NextResponse, type NextRequest } from "next/server";
import { fail, requireUser } from "@/lib/supabase/server";
import { remote } from "@/lib/remote";

const strip = (h?: string) => (h ?? "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").trim().slice(0, 80);
/** Freely licensed landscape photos from Wikimedia Commons, always returned with author and licence. */
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ photos: [] });
  type Page = { title: string; index: number; imageinfo?: { thumburl: string; width: number; height: number; descriptionurl: string; extmetadata?: Record<string, { value: string }> }[] };
  try {
    const r = await remote<{ query?: { pages?: Record<string, Page> } }>(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap fileres:>1600`)}&prop=imageinfo&iiprop=url|size|extmetadata&iiextmetadatafilter=Artist|LicenseShortName&iiurlwidth=1600`, 86400 * 7);
    const photos = Object.values(r.query?.pages ?? {}).sort((a, b) => a.index - b.index)
      .flatMap((p) => { const i = p.imageinfo?.[0]; return i && i.width > i.height * 1.2 && i.width < i.height * 2.6 ? [{ url: i.thumburl, page: i.descriptionurl, title: p.title.replace(/^File:|\.\w+$/g, ""), credit: `${strip(i.extmetadata?.Artist?.value) || "Wikimedia Commons"}, ${strip(i.extmetadata?.LicenseShortName?.value) || "Wikimedia Commons"}` }] : []; });
    return NextResponse.json({ photos: photos.slice(0, 12) });
  } catch (e) { return fail((e as Error).message, 502); }
}
