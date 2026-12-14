"use client";
import { useEffect, useRef } from "react";
import { DropdownMenu as M, Switch as S } from "radix-ui";
import { MoreHorizontal } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { media } from "@/lib/supabase/shared";
import { cn, initials } from "@/lib/utils";
import { Button } from "./button";

export const Panel = ({ className, ...p }: React.ComponentProps<"section">) => <section className={cn("rounded-panel border bg-surface p-4 sm:p-5", className)} {...p} />;

const tones = { plain: "bg-raised text-ink", primary: "bg-primary/12 text-primary", accent: "bg-accent/12 text-accent", good: "bg-good/12 text-good", warn: "bg-warn/14 text-warn", bad: "bg-bad/12 text-bad" };
export type Tone = keyof typeof tones;
export const Badge = ({ tone = "plain", className, ...p }: React.ComponentProps<"span"> & { tone?: Tone }) => <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium [&_svg]:size-3.5", tones[tone], className)} {...p} />;

export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 3;
  const c = ["bg-primary/18 text-primary", "bg-accent/16 text-accent", "bg-good/16 text-good"][hue];
  return src
    ? <img src={media(src)} alt="" className={cn("size-9 shrink-0 rounded-full object-cover", className)} referrerPolicy="no-referrer" />
    : <span aria-hidden className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold", c, className)}>{initials(name)}</span>;
}
export function People({ people, max = 5 }: { people: { name: string; src?: string | null }[]; max?: number }) {
  return (
    <span className="flex items-center" role="img" aria-label={people.map((p) => p.name).join(", ")}>
      {people.slice(0, max).map((p, i) => <span key={i} className="-ml-2 rounded-full bg-surface ring-2 ring-surface first:ml-0"><Avatar name={p.name} src={p.src} className="size-8 text-[11px]" /></span>)}
      {people.length > max && <span className="ml-1.5 text-sm font-medium">+{people.length - max}</span>}
    </span>
  );
}
export function Meter({ value, max, tone = "primary", label, className }: { value: number; max: number; tone?: "primary" | "accent" | "good" | "bad"; label: string; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div role="meter" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cn("h-2 overflow-hidden rounded-full bg-raised", className)}>
      <div className={cn("h-full rounded-full transition-[width] duration-500", { primary: "bg-primary", accent: "bg-accent", good: "bg-good", bad: "bg-bad" }[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}
export function Empty({ icon: Icon, title, body, children }: { icon: React.ComponentType<{ className?: string }>; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-panel border border-dashed px-6 py-12 text-center">
      <Icon className="size-8 text-primary" /><div><h3>{title}</h3>{body && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{body}</p>}</div>{children}
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-panel bg-raised", className)} />;
export const Loading = () => { const { t } = useI18n(); return <div role="status" className="grid gap-4"><span className="sr-only">{t("Yükleniyor", "Loading")}</span><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>; };

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4 py-1">
      <span><span className="block text-sm font-medium">{label}</span>{hint && <span className="block text-[13px] text-muted">{hint}</span>}</span>
      <S.Root checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} className="relative h-7 w-12 shrink-0 rounded-full bg-muted/45 transition-colors data-[state=checked]:bg-primary disabled:opacity-50">
        <S.Thumb className="block size-6 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
      </S.Root>
    </label>
  );
}
export function Segmented<T extends string>({ value, onChange, items, label, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode }[]; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // keep the chosen tab in view on narrow screens without moving the page
  useEffect(() => { const b = box.current, on = b?.querySelector<HTMLElement>("[aria-pressed=true]"); if (b && on) b.scrollLeft = on.offsetLeft - (b.clientWidth - on.offsetWidth) / 2; }, [value]);
  return (
    <div ref={box} role="group" aria-label={label} className={cn("scroll-x relative inline-flex max-w-full gap-1 rounded-xl bg-raised p-1", className)}>
      {items.map((i) => <button key={i.value} type="button" aria-pressed={value === i.value} onClick={() => onChange(i.value)} className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium text-muted transition-colors [&_svg]:size-4", value === i.value && "bg-surface text-ink shadow-sm")}>{i.label}</button>)}
    </div>
  );
}
export interface MenuAction { label: string; icon?: React.ComponentType<{ className?: string }>; onSelect: () => void; danger?: boolean }
export function Menu({ actions, label, children }: { actions: (MenuAction | false | null | undefined)[]; label: string; children?: React.ReactNode }) {
  const list = actions.filter(Boolean) as MenuAction[];
  if (!list.length) return null;
  return (
    <M.Root>
      <M.Trigger asChild>{children ?? <Button variant="ghost" size="iconSm" aria-label={label}><MoreHorizontal /></Button>}</M.Trigger>
      <M.Portal>
        <M.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-xl border bg-surface p-1.5 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          {list.map((a) => <M.Item key={a.label} onSelect={a.onSelect} className={cn("flex h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none data-[highlighted]:bg-raised", a.danger && "text-bad")}>{a.icon && <a.icon className="size-4" />}{a.label}</M.Item>)}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
export function SectionHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3"><h2>{title}</h2><div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{children}</div></div>;
}
