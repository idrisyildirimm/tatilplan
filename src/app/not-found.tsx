import Link from "next/link";
import { Mark } from "@/components/brand";
export default function NotFound() {
  return <main className="grid min-h-dvh place-content-center justify-items-center gap-3 p-6 text-center"><Mark className="size-14" /><h1>Sayfa bulunamadı</h1><p className="text-muted">Page not found</p><Link href="/app" className="font-semibold text-primary">TATİLPLANLA</Link></main>;
}
