"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useI18n } from "@/lib/i18n";
import { Button } from "./ui/button";

export function LocaleSwitch({ onChange }: { onChange?: (l: "tr" | "en") => void }) {
  const { l, setLocale } = useI18n();
  const n = l === "tr" ? "en" : "tr";
  return <Button variant="ghost" size="sm" lang={n} onClick={() => { setLocale(n); onChange?.(n); }}>{n === "en" ? "English" : "Türkçe"}</Button>;
}
export function ThemeSwitch() {
  const { t } = useI18n();
  const { resolvedTheme, setTheme } = useTheme();
  return <Button variant="ghost" size="iconSm" aria-label={t("Açık / koyu tema", "Light / dark theme")} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}><Moon className="dark:hidden" /><Sun className="hidden dark:block" /></Button>;
}
