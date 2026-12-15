import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, requireUser } from "@/lib/supabase/server";
import { getSecrets, getSetting } from "@/lib/secrets";

export const maxDuration = 60;
const Body = z.object({ trip_id: z.uuid(), image: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).max(4_000_000), locale: z.enum(["tr", "en"]) });
const CATS = ["lodging", "transport", "food", "market", "fuel", "taxi", "activity", "shopping", "other"] as const;
/** What a receipt says. Every field may be missing: nothing is guessed, the person checks the form before saving. */
const Receipt = z.object({
  is_receipt: z.boolean(),
  merchant: z.string().max(160).nullable(),
  title: z.string().max(160).nullable(),
  total: z.number().positive().nullable(),
  currency: z.enum(["TRY", "EUR", "USD", "GBP"]).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  category: z.enum(CATS).nullable(),
});
const PROMPT = (l: "tr" | "en") => `Read this photo of a shop receipt, bill or invoice and return one JSON object with exactly these keys:
is_receipt (boolean: false if the photo is not a receipt or bill),
merchant (the shop or business name as printed, or null),
title (a short description of what was bought, 2-5 words, in ${l === "tr" ? "Turkish" : "English"}, for example "${l === "tr" ? "Akşam yemeği" : "Dinner"}", or null),
total (the final amount paid, including tax and tip, as a number with a dot for decimals, or null),
currency (one of TRY, EUR, USD, GBP; TL, ₺ and "TL" mean TRY; null if it cannot be told),
date (the purchase date as YYYY-MM-DD, or null),
category (one of ${CATS.join(", ")}: restaurants and cafés are food, supermarkets are market, petrol stations are fuel).
Only use what is printed on the receipt. Use null for anything you cannot read clearly. Never guess a total.`;

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request");
  const { trip_id, image, locale } = parsed.data;
  const { data: trip } = await auth.db.from("trips").select("id").eq("id", trip_id).maybeSingle(); // RLS: members only
  if (!trip) return fail("not_found", 404);
  if (!(await getSetting("ai_enabled", true))) return fail("ai_not_configured", 503);
  const keys = await getSecrets("ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY");
  let last = fail("ai_not_configured", 503);
  try {
    if (keys.ANTHROPIC_API_KEY) {
      const [, media, data] = image.match(/^data:(image\/\w+);base64,(.+)$/)!;
      const res = await new Anthropic({ apiKey: keys.ANTHROPIC_API_KEY, timeout: 50_000, maxRetries: 1 }).messages.create({
        model: await getSetting("ai_model", "claude-opus-5-5"), max_tokens: 2000, output_config: { effort: "low" },
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: media as "image/jpeg", data } }, { type: "text", text: `${PROMPT(locale)}\nAnswer with the JSON object only.` }] }],
      });
      const out = read(res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
      if (out) return NextResponse.json(out);
    }
    // OpenAI-compatible vision: Gemini first (free), then OpenAI
    const chain = [
      keys.GEMINI_API_KEY && { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: keys.GEMINI_API_KEY, model: await getSetting("gemini_model", "gemini-flash-lite-latest") },
      keys.GEMINI_API_KEY && { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: keys.GEMINI_API_KEY, model: "gemini-flash-latest" },
      keys.OPENAI_API_KEY && { url: "https://api.openai.com/v1/chat/completions", key: keys.OPENAI_API_KEY, model: await getSetting("openai_model", "gpt-4.1-mini") },
    ].filter(Boolean) as { url: string; key: string; model: string }[];
    for (const p of chain) {
      let r: Response;
      try {
        r = await fetch(p.url, {
          method: "POST", signal: AbortSignal.timeout(40_000), headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: p.model, response_format: { type: "json_object" }, messages: [{ role: "user", content: [{ type: "text", text: PROMPT(locale) }, { type: "image_url", image_url: { url: image } }] }] }),
        });
      } catch (e) { console.error("[receipt]", new URL(p.url).host, (e as Error).message); last = fail("ai_failed", 502); continue; }
      const j = (await r.json().catch(() => ({}))) as { error?: { message?: string; status?: string }; choices?: { message: { content: string | null } }[] };
      if (!r.ok) {
        const text = `${j.error?.status ?? ""} ${j.error?.message ?? ""}`;
        console.error("[receipt]", new URL(p.url).host, r.status);
        last = r.status === 401 || r.status === 403 || /API key not valid/i.test(text) ? fail("ai_not_configured", 503) : /insufficient_quota|credit|billing/i.test(text) ? fail("ai_no_credit", 402) : r.status === 429 ? fail("ai_limit", 429) : fail("ai_failed", 502);
        continue;
      }
      const out = read(j.choices?.[0]?.message.content ?? "");
      if (out) return NextResponse.json(out);
      last = fail("ai_failed", 502);
    }
    return last;
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return fail("ai_not_configured", 503);
    console.error("[receipt]", (e as Error).message);
    return fail("ai_failed", 502);
  }
}

function read(text: string) {
  try {
    const raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as Record<string, unknown>;
    // models sometimes send "123,45" or an unknown category: keep what is clear, drop the rest
    const num = typeof raw.total === "string" ? Number(raw.total.replace(/\./g, (m, i, s) => (s.indexOf(",") > i ? "" : m)).replace(",", ".")) : raw.total;
    const r = Receipt.safeParse({
      is_receipt: raw.is_receipt !== false, merchant: str(raw.merchant), title: str(raw.title), total: typeof num === "number" && num > 0 ? Math.round(num * 100) / 100 : null,
      currency: ["TRY", "EUR", "USD", "GBP"].includes(String(raw.currency)) ? raw.currency : null, date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date)) ? raw.date : null,
      category: (CATS as readonly string[]).includes(String(raw.category)) ? raw.category : null,
    });
    return r.success ? r.data : null;
  } catch { return null; }
}
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 160) : null);
