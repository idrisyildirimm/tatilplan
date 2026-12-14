import { cn } from "@/lib/utils";

/** A beach parasol that is also the T of the name: canopy for the bar, pole for the stem. Keep public/icons/icon.svg in step. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8", className)} aria-hidden="true">
      <path d="M15 60c3-8 31-8 34 0Z" fill="var(--sun)" />
      <path d="M32 24v32" stroke="var(--ink)" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M32 5C15 5 3 15 2 31q10-7 20 0C22 20 25.5 11 32 5Z" fill="var(--accent)" />
      <path d="M32 5c17 0 29 10 30 26q-10-7-20 0C42 20 38.5 11 32 5Z" fill="var(--accent)" />
      <path d="M32 5C25.5 11 22 20 22 31q10-7 20 0C42 20 38.5 11 32 5Z" fill="var(--primary)" />
    </svg>
  );
}
export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap font-display text-lg font-extrabold tracking-[-0.01em]", light && "text-white", className)}>
      <Mark className="size-8" /><span>TATİL<span className="text-primary">PLANLA</span></span>
    </span>
  );
}
