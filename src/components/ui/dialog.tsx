"use client";
import { AlertDialog as A, Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { createContext, useCallback, useContext, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./button";

const overlay = "fixed inset-0 z-50 bg-[#0b1629]/55 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0";

/** Bottom sheet on phones, centred dialog from sm up. */
export function Modal({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className={overlay} />
        <D.Content {...(description ? {} : { "aria-describedby": undefined })} className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-photo bg-surface shadow-2xl duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-8 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-panel", wide ? "sm:max-w-3xl" : "sm:max-w-xl")}>
          <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5">
            <div><D.Title className="font-display text-xl font-semibold">{title}</D.Title>{description && <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>}</div>
            <D.Close asChild><Button variant="ghost" size="iconSm" aria-label={t("Kapat", "Close")} className="-mr-2 -mt-1"><X /></Button></D.Close>
          </div>
          <div className="overflow-y-auto px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

type Ask = { title: string; body?: string; action: string; danger?: boolean };
const ConfirmCtx = createContext<(a: Ask) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [ask, setAsk] = useState<(Ask & { done: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((a: Ask) => new Promise<boolean>((done) => setAsk({ ...a, done })), []);
  const close = (v: boolean) => { ask?.done(v); setAsk(null); };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <A.Root open={!!ask} onOpenChange={(o) => !o && close(false)}>
        <A.Portal>
          <A.Overlay className={overlay} />
          <A.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-panel bg-surface p-5 shadow-2xl">
            <A.Title className="font-display text-lg font-semibold">{ask?.title}</A.Title>
            <A.Description className="mt-2 text-sm text-muted">{ask?.body ?? t("Bu işlem geri alınamaz.", "This cannot be undone.")}</A.Description>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => close(false)}>{t("Vazgeç", "Cancel")}</Button>
              <Button variant={ask?.danger === false ? "primary" : "danger"} onClick={() => close(true)}>{ask?.action}</Button>
            </div>
          </A.Content>
        </A.Portal>
      </A.Root>
    </ConfirmCtx.Provider>
  );
}
