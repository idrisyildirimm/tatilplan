import type { NextConfig } from "next";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ws = supabase.replace(/^http/, "ws");
const dev = process.env.NODE_ENV !== "production";

// Only the origins the app really talks to. Photos can come from any https site a member links to.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https: ${supabase}`,
  `media-src 'self' blob: ${supabase}`,
  "font-src 'self' data:",
  `connect-src 'self' blob: ${supabase} ${ws} https://tiles.openfreemap.org${dev ? " ws://localhost:* http://localhost:*" : ""}`,
  "worker-src 'self' blob:",
  `frame-src 'self' blob: ${supabase}`,
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined, // set by the Dockerfile; `next start` keeps working elsewhere
  poweredByHeader: false,
  // App pages render on the client and fetch their own data, so a visited page's server payload can be reused when switching tabs.
  experimental: { staleTimes: { dynamic: 300 } },
  devIndicators: false, // it would cover the mobile navigation
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
