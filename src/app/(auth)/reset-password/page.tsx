import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
export const metadata = { title: "Yeni şifre" };
export default function Page() { return <Suspense><AuthForm mode="reset" /></Suspense>; }
