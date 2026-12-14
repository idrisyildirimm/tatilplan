"use client";
import Link from "next/link";
import { useTrip } from "@/lib/trip";

/** Link to a section of the open trip. Switches without a server round trip, so it also works offline. */
export function TripLink({ to = "", onClick, children, ...p }: { to?: string; children?: React.ReactNode; className?: string; "aria-current"?: "page"; onClick?: () => void; "aria-label"?: string }) {
  const { trip } = useTrip(), href = `/app/trips/${trip.id}${to ? `/${to}` : ""}`;
  return <Link {...p} href={href} onClick={(e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    onClick?.();
    if (!location.pathname.startsWith(`/app/trips/${trip.id}`)) return; // from the dashboard: normal navigation
    e.preventDefault(); history.pushState(null, "", href); window.scrollTo({ top: 0 });
  }}>{children}</Link>;
}
export const mapsUrl = (p: { lat?: number | null; lng?: number | null; name?: string; address?: string }) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.lat && p.lng ? `${p.lat},${p.lng}` : [p.name, p.address].filter(Boolean).join(", "))}`;
export const directionsUrl = (p: { lat?: number | null; lng?: number | null; name?: string; address?: string }) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.lat && p.lng ? `${p.lat},${p.lng}` : [p.name, p.address].filter(Boolean).join(", "))}`;
