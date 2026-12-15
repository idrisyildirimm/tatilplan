"use client";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control text-sm font-semibold transition-[background-color,transform,opacity,box-shadow] active:scale-[.97] disabled:opacity-50 disabled:active:scale-100 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary bg-linear-to-br from-primary to-[#0b6b86] text-primary-fg shadow-[0_1px_0_rgb(255_255_255/.25)_inset,0_8px_20px_-8px_var(--primary)] hover:shadow-[0_1px_0_rgb(255_255_255/.25)_inset,0_12px_26px_-8px_var(--primary)] dark:to-[#8fe3d6]",
        accent: "bg-accent bg-linear-to-br from-accent to-[#c63a2c] text-accent-fg dark:to-coral shadow-[0_1px_0_rgb(255_255_255/.25)_inset,0_8px_20px_-8px_var(--accent)] hover:shadow-[0_1px_0_rgb(255_255_255/.25)_inset,0_12px_26px_-8px_var(--accent)]",
        outline: "border bg-surface text-ink hover:bg-raised",
        ghost: "text-ink hover:bg-raised",
        danger: "bg-bad text-bg hover:opacity-90",
        glass: "bg-white/15 text-white backdrop-blur-md hover:bg-white/25",
      },
      size: { sm: "h-9 px-3", md: "h-11 px-4", lg: "h-12 px-6 text-base", icon: "size-11", iconSm: "size-9" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean; busy?: boolean };
export function Button({ className, variant, size, asChild, busy, children, disabled, type = "button", ...p }: Props) {
  if (asChild) return <Slot.Root className={cn(buttonVariants({ variant, size }), className)} {...p}>{children}</Slot.Root>;
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || busy} aria-busy={busy || undefined} {...p}>{busy && <Loader2 className="animate-spin" />}{children}</button>;
}
