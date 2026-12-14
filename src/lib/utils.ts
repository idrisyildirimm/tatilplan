import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
export const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toLocaleUpperCase("tr") ?? "").join("") || "?";
export const groupBy = <T,>(a: T[], f: (t: T) => string) => a.reduce<Record<string, T[]>>((m, x) => { (m[f(x)] ??= []).push(x); return m; }, {});
export const sumBy = <T,>(a: T[], f: (t: T) => number) => a.reduce((s, x) => s + f(x), 0);
/** Only http(s) links are ever rendered as hrefs. */
export const safeUrl = (u?: string | null) => (u && /^https?:\/\//i.test(u) ? u : undefined);
/** Only same-app paths are accepted as redirect targets. */
export const safePath = (p?: string | null, fallback = "/app") => (p && /^\/(?![/\\])/.test(p) ? p : fallback);
