import "server-only";
import { siteOrigin } from "./origin";
// Wikimedia and OpenStreetMap ask for a User-Agent that says how to reach the operator; anonymous ones are rate limited much sooner.
const UA = `TatilPlanla/1.0 (${siteOrigin()}; group trip planner)`;
/** Fetch JSON from a public data source with a timeout and shared caching. Throws `source_unavailable`. */
export async function remote<T>(url: string, revalidate: number, init: RequestInit = {}, timeout = 12000): Promise<T> {
  try {
    const r = await fetch(url, { ...init, headers: { "User-Agent": UA, Accept: "application/json", ...init.headers }, signal: AbortSignal.timeout(timeout), next: { revalidate } });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as T;
  } catch (e) {
    const c = (e as Error & { cause?: { code?: string; message?: string } }).cause;
    console.warn("[remote]", new URL(url).host, (e as Error).message, c?.code ?? c?.message ?? "");
    throw new Error("source_unavailable");
  }
}
export const coord = (v: string | null, max: number) => { const n = Number(v); return v !== null && v !== "" && Number.isFinite(n) && Math.abs(n) <= max ? n : null; };
