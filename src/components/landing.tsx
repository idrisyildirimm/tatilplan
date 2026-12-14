"use client";
import { AnimatePresence, motion, useInView, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { ArrowRightLeft, FileLock2, Plane, UsersRound, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { computeBalances, minimalTransfers, splitEqual } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Sky } from "./auth/ticket";
import { Logo } from "./brand";
import { ChatToPlan, CREW, InlineScene, SCENES, STAGE, TONES, TransferMap } from "./landing-scenes";
import { LocaleSwitch, ThemeSwitch } from "./switches";
import { Button } from "./ui/button";
import { Avatar } from "./ui/misc";

const H2 = "text-[clamp(1.8rem,1.2rem+2vw,2.9rem)]";
export function Landing({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n(), start = signedIn ? "/app" : "/register", startText = signedIn ? t("Tatillerime git", "Go to my trips") : t("Grubunu kur", "Start your group");
  const facts = [
    [UsersRound, t("Herkes aynı hesabı görür", "Everyone sees the same numbers"), t("Kim ne ödedi, kimin ne ödeyeceği var, grubun her üyesi aynı tablodan takip eder.", "Who has paid and who still has to pay, in one table the whole group shares.")],
    [FileLock2, t("Belgelerin sana özel", "Your documents stay yours"), t("Pasaport ve biletleri yalnızca sen görürsün. Kiminle paylaşacağını sen seçersin.", "Only you see your passport and tickets until you choose who else may.")],
    [WifiOff, t("İnternet yokken de açılır", "Opens without a connection"), t("Telefona uygulama gibi kurulur. Açtığın program çevrimdışı da yanında olur.", "Installs like an app. The programme you opened stays with you offline.")],
  ] as const;
  return (
    <div className="overflow-x-clip">
      <header className="sticky top-0 z-40 border-b bg-bg/90 backdrop-blur-md"><div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-5"><Link href="/" className="mr-auto"><Logo /></Link><LocaleSwitch /><ThemeSwitch />{!signedIn && <Button asChild variant="outline" size="sm" className="ml-2 hidden sm:inline-flex"><Link href="/login">{t("Giriş yap", "Sign in")}</Link></Button>}</div></header>
      <main id="main">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:pb-24 lg:pt-16">
          <div>
            <h1 className="text-[clamp(2.3rem,1.3rem+3.6vw,3.9rem)] leading-[1.02]">{t("Sohbette kalan tatil, burada plana dönüşür.", "The trip stuck in the chat becomes a plan here.")}</h1>
            <p className="mt-5 max-w-md text-lg text-muted">{t("Arkadaş grubunla tarihi bul, oteli oyla, günleri kur ve kimin kime ne borçlu olduğunu hep bil.", "Find the dates with your friends, vote on the hotel, fill the days and always know who owes whom.")}</p>
            <div className="mt-7 flex flex-wrap gap-3"><Button asChild size="lg" variant="accent"><Link href={start}>{startText}</Link></Button>{!signedIn && <Button asChild size="lg" variant="outline"><Link href="/login">{t("Giriş yap", "Sign in")}</Link></Button>}</div>
          </div>
          <ChatToPlan />
        </section>
        <Story />
        <section className="bg-surface"><div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 lg:grid-cols-2">
          <div><h2 className={H2}>{t("Hesabı kapatmanın en kısa yolu", "The shortest way to settle up")}</h2>
            <p className="mt-4 max-w-lg text-lg text-muted">{t("Kim neyi ödediyse yaz. TATİLPLANLA payları kuruşu kuruşuna böler ve en az transferle hesabı kapatır. Para uygulamadan geçmez, yalnızca kaydı tutulur.", "Write down who paid. TATİLPLANLA splits to the cent and clears everything with the fewest transfers. No money moves through the app, it only keeps the record.")}</p>
            <p className="mt-4 font-semibold">{t("Dene: bir harcamayı ödeyen kişiyi değiştir.", "Try it: change who paid for something.")}</p></div>
          <SettleDemo />
        </div></section>
        <section className="mx-auto max-w-6xl px-5 py-20"><dl className="grid gap-10 md:grid-cols-3">{facts.map(([I, h, b]) => <div key={h}><dt className="font-display text-lg font-semibold"><I className="mb-3 size-7 text-accent" />{h}</dt><dd className="mt-1.5 text-muted">{b}</dd></div>)}</dl></section>
        <Departure href={start} label={startText} />
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8"><Logo /><p className="text-sm text-muted">{t("Arkadaş grupları için ortak tatil planı", "Shared trip planning for groups of friends")}</p></footer>
    </div>
  );
}

/** Three steps in the order a group takes them. On wide screens one stage stays in view and changes with the text. */
function Story() {
  const { t } = useI18n(), [on, setOn] = useState(0), list = useRef<HTMLOListElement>(null), S = SCENES[on];
  const { scrollYProgress } = useScroll({ target: list, offset: ["start center", "end center"] }), top = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);
  const steps = [
    [t("Önce herkese uyan tarih", "First, dates that suit everyone"), t("Herkes müsait günlerini işaretler. Uygulama takvimleri üst üste koyar, en iyi aralığı gösterir ve kimin hangi gün gelemediğini yazar.", "Everyone marks their free days. The app lays the calendars over each other, shows the best stretch and tells you who is missing on which day.")],
    [t("Sonra ortak karar", "Then a shared decision"), t("Otel, şehir, restoran ya da bütçe. Seçenekleri koy, grup açık ya da anonim oy versin. Sonuç herkesin ekranında aynı anda güncellenir.", "Hotel, city, restaurant or budget. Add the options and let the group vote, openly or anonymously. The result updates on every screen at once.")],
    [t("Ve haritada kurulan günler", "And days built on a map"), t("Beğendiğin yerleri güne ekle, rotayı ve yol süresini gör. İki plan çakışırsa uygulama seni uyarır.", "Add the places you like to a day and see the route and travel time. If two plans clash, the app warns you.")],
  ];
  return (
    <section className="mx-auto max-w-6xl px-5 py-16 lg:pb-8"><h2 className={cn(H2, "max-w-2xl")}>{t("Fikirden valize üç adım", "Three steps from idea to suitcase")}</h2>
      <div className="grid gap-14 lg:grid-cols-[1fr_1.15fr]">
        <ol ref={list} className="relative lg:pl-12">
          <li aria-hidden className="absolute inset-y-0 left-3 hidden border-l-2 border-dashed lg:block"><motion.span style={{ top }} className="absolute -left-[1px] grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent text-accent-fg"><Plane className="size-5 rotate-135" /></motion.span></li>
          {steps.map(([h, b], i) => <Step key={i} i={i} onSeen={setOn}><h3 className={cn("text-2xl transition-opacity duration-300 lg:text-3xl")}>{h}</h3><p className="mt-3 max-w-md text-lg text-muted">{b}</p><InlineScene i={i} /></Step>)}
        </ol>
        <div className="hidden lg:block"><div aria-hidden className={cn(STAGE, TONES[on], "sticky top-[max(5rem,calc(50vh-16rem))] h-[34rem] overflow-hidden")}>
          <AnimatePresence mode="wait"><motion.div key={on} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -40 }} transition={{ duration: 0.28 }} className="flex w-full justify-center"><S /></motion.div></AnimatePresence>
        </div></div>
      </div>
    </section>
  );
}
function Step({ i, onSeen, children }: { i: number; onSeen: (i: number) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLLIElement>(null), seen = useInView(ref, { margin: "-50% 0px -50% 0px" });
  useEffect(() => { if (seen) onSeen(i); }, [seen, i, onSeen]);
  return <li ref={ref} className="pt-12 lg:flex lg:min-h-[75vh] lg:flex-col lg:justify-center lg:pt-0">{children}</li>;
}

/** The page ends where sign-up begins: the same flight as on the boarding pass, flown by scrolling. */
function Departure({ href, label }: { href: string; label: string }) {
  const { t } = useI18n(), ref = useRef<HTMLDivElement>(null), [p, setP] = useState(0.03), { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.9", "end 0.95"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => setP(0.03 + Math.round(v * 50) / 50 * 0.97));
  return (
    <section className="mx-auto max-w-6xl px-5 pb-12"><div ref={ref} className="grid items-center overflow-hidden rounded-photo border bg-surface lg:grid-cols-[1.25fr_1fr]">
      <Sky progress={p} /><div className="p-7 sm:p-10"><h2 className="text-[clamp(1.6rem,1.2rem+1.4vw,2.3rem)]">{t("Bir sonraki tatil bu sefer gerçekten olsun.", "Make the next trip really happen.")}</h2><Button asChild size="lg" variant="accent" className="mt-6"><Link href={href}>{label}</Link></Button></div>
    </div></section>
  );
}

/** Runs on the same functions the app uses for real balances. */
function SettleDemo() {
  const { t, money } = useI18n();
  const crew = CREW;
  const items = [[t("Villa", "Villa"), 24000], [t("Araç kiralama", "Car rental"), 6200], [t("Balıkçıda akşam", "Dinner by the harbour"), 3880], [t("Tekne turu", "Boat trip"), 5400]] as const;
  const [payer, setPayer] = useState([0, 1, 2, 0]);
  const ex = items.map(([, a], i) => ({ id: String(i), paid_by: crew[payer[i]], amount_base: a, is_personal: false }));
  const sh = ex.flatMap((e) => splitEqual(e.amount_base, crew).map((s) => ({ expense_id: e.id, traveler_id: s.traveler_id, amount_base: s.amount })));
  const moves = minimalTransfers(computeBalances(ex, sh, []));
  return (
    <div className="rounded-panel border bg-surface p-5">
      <ul className="divide-y">{items.map(([n, a], i) => (
        <li key={n} className="flex flex-wrap items-center justify-between gap-2 py-3"><span><span className="font-medium">{n}</span><span className="num ml-2 text-muted">{money(a, "TRY")}</span></span>
          <span role="group" aria-label={t(`${n} için ödeyen`, `Who paid for ${n}`)} className="flex gap-1">{crew.map((c, k) => <button key={c} aria-pressed={payer[i] === k} aria-label={c} onClick={() => setPayer(payer.map((p, j) => (j === i ? k : p)))} className={cn("rounded-full p-0.5 ring-2 ring-transparent transition-opacity", payer[i] === k ? "ring-accent" : "opacity-55 hover:opacity-100")}><Avatar name={c} className="size-9" /></button>)}</span>
        </li>))}</ul>
      <TransferMap moves={moves} format={(n) => money(n, "TRY")} />
      <div aria-live="polite" className="mt-3 rounded-xl bg-raised p-4"><p className="flex items-center gap-2 font-semibold"><ArrowRightLeft className="size-4" />{t(`${moves.length} transferle kapanır`, `Settled with ${moves.length} transfers`)}</p>
        <ul className="mt-2 grid gap-1">{moves.map((m) => <li key={m.from + m.to} className="flex justify-between"><span>{t(`${m.from}, ${m.to} kişisine`, `${m.from} to ${m.to}`)}</span><span className="num font-semibold">{money(m.amount, "TRY")}</span></li>)}</ul></div>
    </div>
  );
}
