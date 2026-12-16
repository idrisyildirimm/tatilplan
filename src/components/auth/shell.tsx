import Link from "next/link";
import { Logo } from "../brand";
import { LocaleSwitch, ThemeSwitch } from "../switches";

/** Plain frame for sign-in, sign-up, password and invite pages: the logo, one boarding pass, nothing else. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end gap-1 p-3 sm:p-5"><LocaleSwitch /><ThemeSwitch /></header>
      <main className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col px-4 pb-12 pt-2 sm:justify-center sm:px-0 sm:pb-20 sm:pt-0">
        <Link href="/" className="mx-auto mb-6 w-fit"><Logo className="text-[32px] [&_svg]:h-14 [&_svg]:w-[4.5rem]" /></Link>
        {children}
      </main>
    </div>
  );
}
