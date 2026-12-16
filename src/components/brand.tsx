import { useId } from "react";
import { cn } from "@/lib/utils";

/** The globe, pin and paper plane. Drawn as vector so it stays sharp at every size. Keep public/icons/icon.svg in step. */
export function Mark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 300 230" className={cn("size-8", className)} aria-hidden="true">
      <defs><clipPath id={id}><circle cx="150" cy="125" r="96"/></clipPath></defs>
  <g clipPath={`url(#${id})`}>
    <rect x="40" y="20" width="220" height="220" fill="#f26a2b"/>
    <circle cx="124" cy="112" r="86" fill="#f8902c"/>
    <circle cx="132" cy="112" r="52" fill="#fcc43d"/>
    <path d="M40 162 C 110 146 180 160 262 112 L262 240 L40 240 Z" fill="#28a3b5"/>
    <path d="M40 210 C 110 194 190 198 262 160 L262 240 L40 240 Z" fill="#1c3f72"/>
    <path d="M40 162 C 110 146 180 160 262 112 M40 210 C 110 194 190 198 262 160" fill="none" stroke="#fff" strokeWidth="5"/>
    <path d="M58 188 C 125 172 190 180 262 136" fill="none" stroke="#fff" strokeWidth="3.5"/>
  </g>
  <path d="M34 132 C 2 154 34 182 96 170 C 140 162 176 134 206 104" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round"/>
  <path d="M34 132 C 2 154 34 182 96 170 C 140 162 176 134 206 104" fill="none" stroke="#1d4f86" strokeWidth="6" strokeLinecap="round" strokeDasharray="11 8"/>
  <path d="M150 68 L294 8 L214 98 Z" fill="#2aa5b8" stroke="#fff" strokeWidth="5" strokeLinejoin="round"/>
  <path d="M214 98 L294 8 L206 132 Z" fill="#1d6a9c" stroke="#fff" strokeWidth="5" strokeLinejoin="round"/>
  <path d="M68 56 a32 32 0 0 1 32 32 c0 24 -32 60 -32 60 s-32 -36 -32 -60 a32 32 0 0 1 32 -32 Z" fill="#28a3b5" stroke="#fff" strokeWidth="5"/>
  <circle cx="68" cy="87" r="11.5" fill="#fff"/>
    </svg>
  );
}
export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 whitespace-nowrap font-display text-[26px] font-extrabold lowercase leading-none tracking-[-0.02em]", className)}>
      <Mark className="h-11 w-14" /><span aria-label="TatilPlanla"><span className={light ? "text-white" : "text-[#1a5a96] dark:text-[#6fb3ea]"}>tatil</span><span className="text-[#f26a2b]">planla</span></span>
    </span>
  );
}
