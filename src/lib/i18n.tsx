"use client";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { fmtMoney } from "./money";

export type Locale = "tr" | "en";
interface Ctx { l: Locale; t: (tr: string, en: string) => string; setLocale: (l: Locale) => void; money: (n: number, c: string, digits?: number) => string }
const I18n = createContext<Ctx>({ l: "tr", t: (a) => a, setLocale: () => {}, money: (n, c) => fmtMoney(n, c) });

/** Every string is written as a Turkish / English pair right where it is used: t("Kaydet", "Save"). */
export function I18nProvider({ initial, children }: { initial: Locale; children: React.ReactNode }) {
  const [l, set] = useState<Locale>(initial);
  const setLocale = useCallback((n: Locale) => {
    document.cookie = `tc-locale=${n};path=/;max-age=31536000;samesite=lax`;
    document.documentElement.lang = n;
    set(n);
  }, []);
  const v = useMemo<Ctx>(() => ({ l, t: (a, b) => (l === "tr" ? a : b), setLocale, money: (n, c, d) => fmtMoney(n, c, l, d) }), [l, setLocale]);
  return <I18n.Provider value={v}>{children}</I18n.Provider>;
}
export const useI18n = () => useContext(I18n);
