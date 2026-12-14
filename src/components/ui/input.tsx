"use client";
import { useId } from "react";
import { cn } from "@/lib/utils";

const base = "w-full rounded-control border bg-surface px-3.5 text-base text-ink placeholder:text-muted/80 sm:text-[15px] aria-[invalid=true]:border-bad disabled:opacity-60";
export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(base, "h-11", className)} {...p} />;
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => <textarea className={cn(base, "min-h-24 py-2.5", className)} {...p} />;
export const Select = ({ className, ...p }: React.ComponentProps<"select">) => <select className={cn(base, "h-11 pr-8", className)} {...p} />;

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; className?: string; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode }) {
  const id = useId();
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children({ id, "aria-describedby": hint || error ? `${id}-d` : undefined, "aria-invalid": error ? true : undefined })}
      {(error || hint) && <p id={`${id}-d`} className={cn("text-[13px]", error ? "text-bad" : "text-muted")}>{error || hint}</p>}
    </div>
  );
}
