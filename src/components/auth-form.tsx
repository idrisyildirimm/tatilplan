"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { explain } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { sb } from "@/lib/supabase/client";
import { safePath } from "@/lib/utils";
import { boarding, Ticket } from "./auth/ticket";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/input";

const google = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "true";
export function AuthForm({ mode }: { mode: "login" | "register" | "forgot" | "reset" }) {
  const { t, l } = useI18n();
  const router = useRouter(), q = useSearchParams(), next = safePath(q.get("next"));
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(q.get("error") ? t("Bağlantı geçersiz ya da süresi dolmuş.", "That link is invalid or has expired.") : "");
  const [show, setShow] = useState(false), [left, setLeft] = useState(false);
  const [done, setDone] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const back = (n: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(n)}`;
  const keep = next !== "/app" ? `?next=${encodeURIComponent(next)}` : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    const a = sb().auth;
    try {
      if (mode === "login") { const { error } = await a.signInWithPassword({ email: f.email, password: f.password }); if (error) throw error; setLeft(true); await boarding(); router.replace(next); router.refresh(); return; }
      if (mode === "register") {
        const { data, error } = await a.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.name.trim(), locale: l }, emailRedirectTo: back(next) } });
        if (error) throw error;
        if (data.session) { setLeft(true); await boarding(); router.replace(next); router.refresh(); return; }
        setDone(t("Hesabını doğrulaman için e-postana bir bağlantı gönderdik.", "We sent a link to your email to confirm your account."));
      }
      if (mode === "forgot") { const { error } = await a.resetPasswordForEmail(f.email, { redirectTo: back("/reset-password") }); if (error) throw error; setDone(t("Bu adresle bir hesap varsa, şifre yenileme bağlantısı yolda.", "If an account exists for this address, a reset link is on its way.")); }
      if (mode === "reset") { const { error } = await a.updateUser({ password: f.password }); if (error) throw error; setLeft(true); await boarding(); router.replace("/app"); return; }
    } catch (x) { setError(explain((x as Error).message)); }
    setBusy(false);
  }
  const title = { login: t("Tekrar hoş geldin", "Welcome back"), register: t("Ekibe katıl", "Join the crew"), forgot: t("Şifreni yenile", "Reset your password"), reset: t("Yeni şifre belirle", "Choose a new password") }[mode];
  const cta = { login: t("Giriş yap", "Sign in"), register: t("Hesap oluştur", "Create account"), forgot: t("Bağlantı gönder", "Send link"), reset: t("Şifreyi kaydet", "Save password") }[mode];
  const filled = [mode === "register" && Math.min(f.name.trim().length / 3, 1), mode !== "reset" && (/^\S+@\S+\.\S+$/.test(f.email) ? 1 : Math.min(f.email.length / 30, 0.6)), mode !== "forgot" && Math.min(f.password.length / 8, 1)].filter((x) => x !== false);
  return (
    <form onSubmit={submit}>
      <Ticket progress={filled.reduce((a, b) => a + b, 0) / filled.length} state={left || done ? "done" : busy ? "busy" : error ? "error" : "idle"} stub={<><Button type="submit" size="lg" busy={busy} className="w-full">{cta}</Button>
      <p className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm [&_a]:py-1.5 [&_a]:font-semibold [&_a]:text-primary">
        {mode === "login" && <><Link href={`/register${keep}`}>{t("Hesap oluştur", "Create an account")}</Link><Link href="/forgot-password">{t("Şifremi unuttum", "Forgot password")}</Link></>}
        {mode !== "login" && <Link href={`/login${keep}`}>{t("Giriş sayfasına dön", "Back to sign in")}</Link>}
      </p>
      </>}>
        <h1 className="text-center text-[1.75rem]">{title}</h1>
        {done ? <><p role="status" className="mt-5 rounded-xl bg-good/12 p-4 text-good">{done}</p><Link href={`/login${keep}`} className="mt-4 block py-1.5 text-center text-sm font-semibold text-primary">{t("Giriş sayfasına dön", "Back to sign in")}</Link></> : <div className="mt-5 grid gap-4">
              {google && (mode === "login" || mode === "register") && <><Button variant="outline" onClick={() => sb().auth.signInWithOAuth({ provider: "google", options: { redirectTo: back(next) } })}><GoogleG />{t("Google ile devam et", "Continue with Google")}</Button><p className="text-center text-sm text-muted">{t("ya da e-posta ile", "or with email")}</p></>}
              {mode === "register" && <Field label={t("Ad soyad", "Full name")}>{(p) => <Input {...p} required maxLength={120} autoComplete="name" value={f.name} onChange={set("name")} />}</Field>}
              {mode !== "reset" && <Field label={t("E-posta", "Email")}>{(p) => <Input {...p} type="email" required autoComplete="email" value={f.email} onChange={set("email")} />}</Field>}
              {mode !== "forgot" && <Field label={t("Şifre", "Password")} hint={mode === "login" ? undefined : t("En az 8 karakter", "At least 8 characters")}>{(p) => <div className="relative"><Input {...p} type={show ? "text" : "password"} className="pr-20" required minLength={mode === "login" ? undefined : 8} autoComplete={mode === "login" ? "current-password" : "new-password"} value={f.password} onChange={set("password")} /><button type="button" aria-label={show ? t("Yazdığımı gizle", "Hide what I typed") : t("Yazdığımı göster", "Show what I typed")} onMouseDown={(e) => e.preventDefault()} onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 px-3.5 text-sm font-semibold text-primary">{show ? t("Gizle", "Hide") : t("Göster", "Show")}</button></div>}</Field>}
              {error && <p role="alert" className="rounded-xl bg-bad/12 px-3.5 py-2.5 text-sm text-bad">{error}</p>}
        </div>}
      </Ticket>
    </form>
  );
}
const GoogleG = () => <svg viewBox="0 0 24 24" aria-hidden><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.3 5.3 0 0 1-2.3 3.4v2.9h3.7c2.2-2 3.4-5 3.4-8.5Z" /><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9a7 7 0 0 1-10.4-3.7H1.7v3A11.5 11.5 0 0 0 12 23.5Z" /><path fill="#FBBC05" d="M5.5 14.1a6.9 6.9 0 0 1 0-4.4v-3H1.7a11.5 11.5 0 0 0 0 10.3l3.8-3Z" /><path fill="#EA4335" d="M12 5.1c1.7 0 3.2.6 4.4 1.7l3.3-3.2A11.5 11.5 0 0 0 1.7 6.8l3.8 3A6.9 6.9 0 0 1 12 5Z" /></svg>;
