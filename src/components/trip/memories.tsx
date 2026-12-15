"use client";
import { Camera, ChevronLeft, ChevronRight, Download, MapPin, Play, Star, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { act, explain, useTable } from "@/lib/data";
import { fmt, iso, nights } from "@/lib/dates";
import { useFinance } from "@/lib/finance";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { useActivities, usePlaces } from "@/lib/trip-data";
import type { Memory, Review } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Modal, useConfirm } from "../ui/dialog";
import { Textarea } from "../ui/input";
import { Avatar, Empty, Panel, People, SectionHead } from "../ui/misc";
import { TripLink } from "./link";
import { Story } from "./story";

const TYPES = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"];
function useSigned(rows: Memory[]) {
  const [urls, set] = useState<Record<string, string>>({}), paths = rows.map((r) => r.path), key = paths.join();
  useEffect(() => {
    if (!paths.length) return;
    let live = true;
    const load = () => void sb().storage.from("memories").createSignedUrls(paths, 3600).then(({ data }) => { if (live && data) set(Object.fromEntries(data.flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl]] : [])))); });
    load(); const i = setInterval(load, 50 * 60_000);
    return () => { live = false; clearInterval(i); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}
export function Memories() {
  const { trip, people, userName, avatar, isAdmin, chosen, travelerAvatar } = useTrip(), { uid } = useMe(), { t, l, money } = useI18n(), f = useFinance(), { activities } = useActivities(), places = usePlaces().rows, { rows } = useTable<Memory>("memories", { trip_id: trip.id }, { order: "created_at" }), { rows: reviews } = useTable<Review>("trip_reviews", { trip_id: trip.id }), urls = useSigned(rows), [busy, setBusy] = useState<string | null>(null), [view, setView] = useState<number | null>(null), [story, setStory] = useState(false), confirm = useConfirm();
  async function upload(files: FileList | null) {
    const list = [...(files ?? [])]; let ok = 0;
    for (const [i, file] of list.entries()) {
      setBusy(`${i + 1}/${list.length}`);
      if (!TYPES.includes(file.type)) { toast.error(`${file.name}: ${explain("mime type")}`); continue; } if (file.size > 100 * 1024 * 1024) { toast.error(`${file.name}: ${explain("exceeded the maximum")}`); continue; }
      const path = `${trip.id}/${crypto.randomUUID()}.${file.type === "video/quicktime" ? "mov" : file.type.split("/")[1]}`, up = await sb().storage.from("memories").upload(path, file, { contentType: file.type });
      if (up.error) { toast.error(explain(up.error.message)); continue; }
      const { error } = await sb().from("memories").insert({ trip_id: trip.id, path, kind: file.type.startsWith("video") ? "video" : "image", taken_on: iso(new Date(file.lastModified)) });
      if (error) { await sb().storage.from("memories").remove([path]); toast.error(explain(error.message)); } else ok++;
    }
    setBusy(null); if (ok) await act(Promise.resolve({ error: null }), ["memories"], t(`${ok} dosya eklendi`, `${ok} files added`));
  }
  const remove = async (m: Memory) => { if (!(await confirm({ title: t("Bu anı silinsin mi?", "Delete this memory?"), action: t("Sil", "Delete") }))) return; if (await act(sb().storage.from("memories").remove([m.path]))) { await act(sb().from("memories").delete().eq("id", m.id), ["memories"]); setView(null); } };
  const visited = places.filter((p) => p.visited), m = view !== null ? rows[view] : undefined, avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0, step = (d: number) => setView((v) => (v === null ? v : (v + d + rows.length) % rows.length));
  return (
    <>
      <button onClick={() => setStory(true)} className="sheen relative mb-4 flex w-full items-center gap-4 overflow-hidden rounded-panel bg-linear-to-br from-[#0e7490] via-[#db2777] to-[#f59e0b] p-5 text-left text-white shadow-lg">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/20 ring-2 ring-white/60"><Play className="size-6 fill-white" /></span>
        <span><span className="block font-display text-xl font-bold">{t("Tatil hikâyesini oynat", "Play the trip story")}</span><span className="block text-sm text-white/85">{t("Rakamlar, harcamalar, günler ve fotoğraflar, kısa bir hikâye olarak.", "Numbers, spending, days and photos as a short story.")}</span></span>
      </button>
      <Story open={story} onClose={() => setStory(false)} memories={rows} urls={urls} reviews={reviews} />
      <Panel className="mb-8"><h2>{t("Tatil özeti", "Trip summary")}</h2><p className="mt-2 max-w-2xl text-lg leading-relaxed">{t(`${chosen.map((c) => c.city).join(", ") || trip.name}, ${nights(trip.start_date, trip.end_date) + 1} gün, ${people.length} kişi. ${activities.length} aktivite, ${visited.length} ziyaret edilen yer, ${rows.length} anı.`, `${chosen.map((c) => c.city).join(", ") || trip.name}: ${nights(trip.start_date, trip.end_date) + 1} days, ${people.length} people, ${activities.length} activities, ${visited.length} places visited, ${rows.length} memories.`)}</p><div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3"><People people={people.map((p) => ({ name: p.name, src: travelerAvatar(p.id) }))} max={8} /><p className="num text-sm text-muted">{t("Gerçek harcama", "Actual spending")} <b className="text-base text-ink">{money(f.spent, trip.currency)}</b>, {t("kişi başı", "per person")} {money(f.perHead, trip.currency)}</p>{avg > 0 && <p className="flex items-center gap-1.5 text-sm"><Star className="size-4 fill-sun text-sun" /><b>{avg.toFixed(1)}</b> ({t(`${reviews.length} yorum`, `${reviews.length} reviews`)})</p>}</div></Panel>
      <SectionHead title={t("Fotoğraf ve videolar", "Photos and videos")}><label className={cn("inline-flex h-11 cursor-pointer items-center gap-2 rounded-control bg-primary px-4 text-sm font-semibold text-primary-fg focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring", busy && "pointer-events-none opacity-60")}><Upload className="size-4" />{busy ? t(`Yükleniyor ${busy}`, `Uploading ${busy}`) : t("Fotoğraf ekle", "Add photos")}<input type="file" multiple accept={TYPES.join()} className="sr-only" onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} /></label></SectionHead>
      {!rows.length ? <Empty icon={Camera} title={t("Albüm boş", "The album is empty")} body={t("Fotoğrafları yalnızca bu grubun üyeleri görebilir.", "Only members of this group can see the photos.")} /> : <ul className="columns-2 gap-2.5 sm:columns-3">{rows.map((x, i) => <li key={x.id} className="mb-2.5 break-inside-avoid"><button onClick={() => setView(i)} aria-label={x.caption || t(`${i + 1}. anı`, `Memory ${i + 1}`)} className="relative block w-full overflow-hidden rounded-xl bg-raised">{!urls[x.path] ? <span className="block aspect-[4/3] animate-pulse" /> : x.kind === "image" ? <img src={urls[x.path]} alt={x.caption} loading="lazy" className="w-full" /> : <><video src={`${urls[x.path]}#t=0.1`} preload="metadata" muted playsInline className="w-full" /><span className="absolute inset-0 grid place-items-center"><Play className="size-11 rounded-full bg-black/55 p-2.5 text-white" /></span></>}</button></li>)}</ul>}
      {visited.length > 0 && <section className="mt-10"><h2 className="mb-3">{t("Gittiğiniz yerler", "Places you visited")}</h2><ul className="flex flex-wrap gap-2">{visited.map((p) => <li key={p.id} className="flex items-center gap-1.5 rounded-full border bg-surface px-3 py-1.5 text-sm"><MapPin className="size-3.5 text-accent" />{p.name}</li>)}</ul></section>}{!visited.length && <p className="mt-8 text-sm text-muted">{t("Gittiğiniz yerleri", "Mark the places you visited in")} <TripLink to="places" className="font-semibold text-primary">{t("Mekânlar", "Places")}</TripLink>{t(" bölümünde işaretleyin, burada listelensin.", " to list them here.")}</p>}
      <section className="mt-10 grid items-start gap-6 md:grid-cols-2"><div><h2 className="mb-3">{t("Yorumlar", "Reviews")}</h2>{!reviews.length && <p className="text-muted">{t("İlk yorumu sen yaz.", "Write the first review.")}</p>}<ul className="grid gap-4">{reviews.map((r) => <li key={r.user_id} className="flex gap-3"><Avatar name={userName(r.user_id)} src={avatar(r.user_id)} /><div><p className="font-semibold">{userName(r.user_id)}</p><Stars n={r.rating} />{r.body && <p className="mt-1 whitespace-pre-wrap">{r.body}</p>}</div></li>)}</ul></div><ReviewForm key={reviews.find((r) => r.user_id === uid)?.created_at ?? "new"} mine={reviews.find((r) => r.user_id === uid)} /></section>
      <Modal wide open={!!m} onOpenChange={(o) => !o && setView(null)} title={m?.caption || (m ? fmt(m.taken_on ?? m.created_at, "d MMMM yyyy", l) : "")}>{m && <><div className="relative grid min-h-60 place-items-center">{m.kind === "image" ? <img src={urls[m.path]} alt={m.caption} className="max-h-[65dvh] rounded-xl object-contain" /> : <video key={m.id} src={urls[m.path]} controls autoPlay playsInline className="max-h-[65dvh] rounded-xl" />}{rows.length > 1 && <><Button variant="outline" size="icon" aria-label={t("Önceki", "Previous")} onClick={() => step(-1)} className="absolute left-2 rounded-full"><ChevronLeft /></Button><Button variant="outline" size="icon" aria-label={t("Sonraki", "Next")} onClick={() => step(1)} className="absolute right-2 rounded-full"><ChevronRight /></Button></>}</div><div className="mt-3 flex items-center justify-between gap-3"><p className="text-sm text-muted">{userName(m.user_id)}</p><div className="flex gap-2"><Button asChild variant="outline" size="sm"><a href={urls[m.path]} target="_blank" rel="noreferrer"><Download />{t("Aç", "Open")}</a></Button>{(m.user_id === uid || isAdmin) && <Button variant="ghost" size="sm" className="text-bad" onClick={() => void remove(m)}><Trash2 />{t("Sil", "Delete")}</Button>}</div></div></>}</Modal>
    </>
  );
}
const Stars = ({ n }: { n: number }) => <span role="img" aria-label={`${n} / 5`} className="flex">{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cn("size-4", i <= n ? "fill-sun text-sun" : "text-line")} />)}</span>;
function ReviewForm({ mine }: { mine?: Review }) {
  const { trip } = useTrip(), { uid } = useMe(), { t } = useI18n(), [n, setN] = useState(mine?.rating ?? 0), [body, setBody] = useState(mine?.body ?? "");
  return <form className="rounded-panel border bg-surface p-5" onSubmit={(e) => { e.preventDefault(); if (n) void act(sb().from("trip_reviews").upsert({ trip_id: trip.id, user_id: uid, rating: n, body: body.trim() }), ["trip_reviews"], t("Yorumun kaydedildi", "Review saved")); }}><fieldset><legend className="mb-1 font-semibold">{t("Tatil nasıldı?", "How was the trip?")}</legend><div className="-ml-1.5 flex">{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" aria-label={t(`${i} yıldız`, `${i} stars`)} aria-pressed={n === i} onClick={() => setN(i)} className="p-1.5"><Star className={cn("size-7", i <= n ? "fill-sun text-sun" : "text-muted")} /></button>)}</div></fieldset><Textarea aria-label={t("Yorum", "Review")} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("En güzel an, bir dahaki sefere değiştireceğin şey", "The best moment, what you would change next time")} className="my-3" /><Button type="submit" disabled={!n}>{mine ? t("Yorumu güncelle", "Update review") : t("Yorumu kaydet", "Save review")}</Button></form>;
}
