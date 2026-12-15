import { NextResponse, type NextRequest } from "next/server";
import { fail, requireUser } from "@/lib/supabase/server";
import { remote } from "@/lib/remote";

type Page = { title: string; index?: number; imageinfo?: { thumburl: string; width: number; height: number; descriptionurl: string; extmetadata?: Record<string, { value: string }> }[] };
type Answer = { query?: { pages?: Record<string, Page> }; error?: { code: string } };
const strip = (h?: string) => (h ?? "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").trim().slice(0, 80);
const INFO = "prop=imageinfo&iiprop=url|size|extmetadata&iiextmetadatafilter=Artist|LicenseShortName&iiurlwidth=1600";

/** Successful searches only, kept for a day per server. */
const memo = new Map<string, { photos: Photo[]; until: number }>();
type Photo = { url: string; page: string; title: string; credit: string };

/** Landscape photos at least 1600 px wide, with author and licence. */
function photos(a: Answer): Photo[] {
  return Object.values(a.query?.pages ?? {}).sort((x, y) => (x.index ?? 0) - (y.index ?? 0)).flatMap((p) => {
    const i = p.imageinfo?.[0];
    if (!i || !/\.jpe?g$/i.test(p.title) || i.width < 1600 || i.width <= i.height * 1.2 || i.width >= i.height * 2.6) return [];
    return [{ url: i.thumburl, page: i.descriptionurl, title: p.title.replace(/^(File|Dosya):|\.\w+$/g, ""), credit: `${strip(i.extmetadata?.Artist?.value) || "Wikimedia Commons"}, ${strip(i.extmetadata?.LicenseShortName?.value) || "Wikimedia Commons"}` }];
  });
}

/** Commons full-text search. It sometimes answers "too busy" with HTTP 200, so it is never cached and is tried again a little later. */
async function search(q: string) {
  for (let n = 0; n < 3; n++) {
    if (n) await new Promise((ok) => setTimeout(ok, 600 * n));
    const a = await remote<Answer>(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap fileres:>1600`)}&${INFO}`, 0, { cache: "no-store" });
    if (!a.error) return photos(a);
    console.warn("[photos]", a.error.code);
  }
  return null;
}

/** Photos used in the Wikipedia article with this name (Turkish, then English). Needs no search engine, so it works when search is busy. */
async function article(q: string) {
  for (const lang of ["tr", "en"]) {
    const a = await remote<Answer>(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&redirects=1&titles=${encodeURIComponent(q)}&generator=images&gimlimit=60&${INFO}`, 86400).catch(() => ({}) as Answer);
    const found = photos(a);
    if (found.length) return found;
  }
  return [];
}

/** Freely licensed landscape photos from Wikimedia Commons, always returned with author and licence. */
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ photos: [] });
  const key = q.toLocaleLowerCase("tr"), hit = memo.get(key);
  if (hit && hit.until > Date.now()) return NextResponse.json({ photos: hit.photos });
  try {
    const found = await search(q).catch(() => null);
    const list = found?.length ? found : await article(q);
    if (!list.length && found === null) throw new Error("source_unavailable");
    const out = list.slice(0, 12);
    if (out.length) { if (memo.size > 300) memo.delete(memo.keys().next().value!); memo.set(key, { photos: out, until: Date.now() + 86400_000 }); }
    return NextResponse.json({ photos: out });
  } catch (e) { return fail((e as Error).message, 502); }
}
