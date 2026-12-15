import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app", name: "TATİLPLANLA", short_name: "TATİLPLANLA", description: "Arkadaş grubunla tatili birlikte planla.", lang: "tr", start_url: "/app", scope: "/", display: "standalone", orientation: "any",
    background_color: "#f3f6fa", theme_color: "#1d4e9e", categories: ["travel", "lifestyle"], related_applications: [{ platform: "webapp", url: "/manifest.webmanifest" }], prefer_related_applications: false,
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
  };
}
