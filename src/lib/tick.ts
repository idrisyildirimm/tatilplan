"use client";
import { useEffect, useState } from "react";
/** Re-renders on an interval; returns the current time (0 during server rendering). */
export function useTick(ms: number) {
  const [now, set] = useState(0);
  useEffect(() => { const f = () => set(Date.now()); const a = setTimeout(f, 0), i = setInterval(f, ms); return () => { clearTimeout(a); clearInterval(i); }; }, [ms]);
  return now;
}
