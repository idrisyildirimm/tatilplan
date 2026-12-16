import { Backdrop } from "@/components/backdrop";
import { siteOrigin } from "@/lib/origin";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { Providers } from "@/components/providers";
import "./globals.css";

const display = Bricolage_Grotesque({ variable: "--font-disp", subsets: ["latin", "latin-ext"] });
const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: "TATİLPLANLA", template: "%s | TATİLPLANLA" },
  description: "Arkadaş grubunla tatili birlikte planla: tarih, otel, program, ortak masraflar ve anılar tek yerde.",
  appleWebApp: { capable: true, title: "TATİLPLANLA", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  openGraph: { title: "TATİLPLANLA", description: "Arkadaş grubunla tatili birlikte planla.", type: "website" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f3f6fa" }, { media: "(prefers-color-scheme: dark)", color: "#0c1a33" }] };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = (await cookies()).get("tc-locale")?.value === "en" ? "en" : "tr";
  return (
    <html lang={locale} className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh antialiased"><Backdrop /><Providers locale={locale}>{children}</Providers></body>
    </html>
  );
}
