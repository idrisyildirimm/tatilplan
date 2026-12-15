"use client";
import { MotionConfig } from "framer-motion";
import { ThemeProvider } from "next-themes";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { I18nProvider, type Locale } from "@/lib/i18n";
import "@/lib/install";
import { ConfirmProvider } from "./ui/dialog";

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <MotionConfig reducedMotion="user">
        <I18nProvider initial={locale}>
          <ConfirmProvider>{children}</ConfirmProvider>
          <Toaster position="top-center" toastOptions={{ style: { background: "var(--surface)", color: "var(--ink)", border: "1px solid var(--line)", fontFamily: "var(--font-sans)", fontSize: 14 } }} />
        </I18nProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
