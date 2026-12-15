"use client";
import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

// The Web Speech API: Safari on iPhone (14.5+), Chrome and Edge. Speech is turned into text by the browser's own service.
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const Ctor = () => (typeof window === "undefined" ? undefined : ((window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition));
const useSupported = () => useSyncExternalStore(() => () => {}, () => !!Ctor(), () => false);

/** A microphone button: what you say is written into the box, and you can edit it before sending. */
export function VoiceButton({ value, onText, onDone }: { value: string; onText: (s: string) => void; onDone?: (s: string) => void }) {
  const { t, l } = useI18n(), ok = useSupported(), [on, setOn] = useState(false), rec = useRef<Rec | null>(null), base = useRef(""), last = useRef("");
  useEffect(() => () => rec.current?.abort(), []);
  if (!ok) return null;
  function start() {
    const C = Ctor()!; const r = new C(); rec.current = r;
    r.lang = l === "tr" ? "tr-TR" : "en-US"; r.interimResults = true; r.continuous = false;
    base.current = value.trim() ? `${value.trim()} ` : ""; last.current = value;
    r.onresult = (e) => { let s = ""; for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript; last.current = (base.current + s).slice(0, 1500); onText(last.current); };
    r.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") toast.error(t("Mikrofon izni verilmedi. Telefonun ayarlarından bu uygulamaya mikrofon izni ver.", "Microphone access was denied. Allow it in your settings.")); else if (e.error !== "aborted" && e.error !== "no-speech") toast.error(t("Ses anlaşılamadı, tekrar dene.", "Could not catch that. Try again.")); };
    r.onend = () => { setOn(false); rec.current = null; if (last.current.trim().length >= 3 && last.current !== value) onDone?.(last.current); };
    try { r.start(); setOn(true); } catch { setOn(false); }
  }
  return <Button type="button" variant={on ? "accent" : "outline"} size="icon" onClick={() => (on ? rec.current?.stop() : start())} aria-pressed={on} aria-label={on ? t("Dinlemeyi bitir", "Stop listening") : t("Sesle sor", "Ask by voice")} className={cn(on && "animate-pulse")}>{on ? <Square /> : <Mic />}</Button>;
}
