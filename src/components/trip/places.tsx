"use client";
import { PhotoCredit } from "../cover";
import { CalendarPlus, Check, Clock, ExternalLink, Heart, MapPin, MapPinned, Pencil, Phone, Plus, Search, Star, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { act, api, explain, useTable } from "@/lib/data";
import { haversine, zonedNow } from "@/lib/dates";
import { useI18n } from "@/lib/i18n";
import { PLACE_CATS, options } from "@/lib/labels";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import { usePlaces } from "@/lib/trip-data";
import type { Activity, Favorite, Place } from "@/lib/types";
import { tint } from "@/lib/tints";
import { cn, safeUrl } from "@/lib/utils";
import { EntityForm } from "../entity-form";
import { Button } from "../ui/button";
import { Modal, useConfirm } from "../ui/dialog";
import { Input } from "../ui/input";
import { Badge, Empty, Loading, Menu, SectionHead, Segmented } from "../ui/misc";
import { ActivityDialog } from "./activity-dialog";
import { mapsUrl } from "./link";

type Hit = Omit<Place, "id" | "trip_id" | "rating" | "rating_count" | "notes" | "visited" | "created_by"> & { detail?: string };
export function Places() {
  const { trip, chosen } = useTrip(), { uid } = useMe(), { t, l } = useI18n(), { rows, loading } = usePlaces(), { rows: favs } = useTable<Favorite>("place_favorites", { trip_id: trip.id }), [tab, setTab] = useState<"mine" | "find">(), [edit, setEdit] = useState<Partial<Place> | null>(null), [act_, setAct] = useState<Partial<Activity> | null>(null), [cat, setCat] = useState(""), [only, setOnly] = useState(false);
  const now = tab ?? (rows.length ? "mine" : "find"), list = rows.filter((p) => (!cat || p.category === cat) && (!only || favs.some((f) => f.place_id === p.id))).sort((a, b) => favs.filter((f) => f.place_id === b.id).length - favs.filter((f) => f.place_id === a.id).length);
  const today = zonedNow(trip.timezone).day, plan = (p: Place) => setAct({ title: p.name, place_name: p.name, address: p.address, lat: p.lat, lng: p.lng, category: p.category, place_id: p.id, source: "place", reservation_url: p.booking_url, day: today > trip.start_date && today <= trip.end_date ? today : trip.start_date });
  return (
    <>
      <SectionHead title={t("Mekânlar", "Places")}><Segmented label={t("Görünüm", "View")} value={now} onChange={setTab} items={[{ value: "find", label: <><Search />{t("Keşfet", "Discover")}</> }, { value: "mine", label: <><MapPinned />{t(`Listemiz (${rows.length})`, `Our list (${rows.length})`)}</> }]} /><Button variant="outline" onClick={() => setEdit({})}><Plus />{t("Elle ekle", "Add by hand")}</Button></SectionHead>
      {now === "find" ? <Discover saved={rows} cities={chosen.filter((d) => d.lat && d.lng)} /> : <>
        <div className="scroll-x mb-4 flex gap-2"><Chip on={only} onClick={() => setOnly(!only)}><Heart className="size-4" />{t("Favoriler", "Favourites")}</Chip>{Object.entries(PLACE_CATS).filter(([k]) => rows.some((p) => p.category === k)).map(([k, C]) => <Chip key={k} on={cat === k} onClick={() => setCat(cat === k ? "" : k)}><C.icon className="size-4" />{C[l]}</Chip>)}</div>
        {loading ? <Loading /> : !list.length ? <Empty icon={MapPinned} title={rows.length ? t("Bu filtrede mekân yok", "No places match") : t("Listeniz boş", "Your list is empty")} body={t("Keşfet bölümünden ekle ya da bildiğin bir yeri elle yaz.", "Add some from Discover, or enter a place you know.")} /> : <ul className="grid gap-4 sm:grid-cols-2">{list.map((p) => <PlaceCard key={p.id} p={p} favs={favs.filter((f) => f.place_id === p.id)} uid={uid} onEdit={() => setEdit(p)} onPlan={() => plan(p)} />)}</ul>}</>}
      <Modal open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? t("Mekânı düzenle", "Edit place") : t("Mekân ekle", "Add a place")}>{edit && <EntityForm initial={{ category: "restaurant", ...edit, rating: edit.rating ?? "" }} submit={t("Kaydet", "Save")} validate={(v) => (Number(v.rating) > 5 ? { rating: t("0 ile 5 arasında olmalı.", "Must be between 0 and 5.") } : null)} fields={[{ name: "name", label: t("Ad", "Name"), type: "text", required: true, max: 200 }, { name: "category", label: t("Kategori", "Category"), type: "select", options: options(PLACE_CATS, l) }, { name: "address", label: t("Adres", "Address"), type: "geo", near: chosen[0]?.lat && chosen[0].lng ? { lat: chosen[0].lat, lng: chosen[0].lng } : undefined }, { name: "opening_hours", label: t("Çalışma saatleri", "Opening hours"), type: "text", half: true }, { name: "price_range", label: t("Fiyat aralığı", "Price range"), type: "text", half: true, placeholder: "₺₺" }, { name: "rating", label: t("Puan (0-5)", "Rating (0-5)"), type: "number", step: 0.1, half: true, hint: t("Gördüğün puanı yaz.", "Enter the rating you saw.") }, { name: "phone", label: t("Telefon", "Phone"), type: "tel", half: true }, { name: "website", label: t("Web sitesi", "Website"), type: "url", placeholder: "https://" }, { name: "booking_url", label: t("Rezervasyon bağlantısı", "Booking link"), type: "url", placeholder: "https://" }, { name: "photo_url", label: t("Fotoğraf bağlantısı", "Photo link"), type: "url", placeholder: "https://" }, { name: "notes", label: t("Not", "Note"), type: "textarea" }]}
        onSubmit={async (v) => { const q = sb().from("places"); if (await act(edit.id ? q.update(v).eq("id", edit.id) : q.insert({ ...v, trip_id: trip.id }), ["places"], t("Kaydedildi", "Saved"))) { setEdit(null); setTab("mine"); } }} />}</Modal>
      <ActivityDialog key={act_?.place_id} value={act_} onClose={() => setAct(null)} />
    </>
  );
}
const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" aria-pressed={on} onClick={onClick} className={cn("flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium", on ? "border-primary bg-primary text-primary-fg" : "bg-surface hover:bg-raised")}>{children}</button>;
function Photo({ p }: { p: Pick<Place, "photo_url" | "photo_credit" | "category" | "name"> }) {
  const C = PLACE_CATS[p.category] ?? PLACE_CATS.other, [bad, setBad] = useState(false);
  return p.photo_url && !bad ? <figure className="relative"><img src={p.photo_url} alt={p.name} loading="lazy" onError={() => setBad(true)} className="aspect-[16/9] w-full object-cover" />{p.photo_credit && <PhotoCredit overlay text={p.photo_credit} className="absolute bottom-1.5 right-1.5 max-w-[calc(100%-0.75rem)]" />}</figure> : <div aria-hidden className="relative grid h-28 place-items-center overflow-hidden text-white" style={tint(p.category)}><div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/.09)_0_10px,transparent_10px_22px)]" /><C.icon className="absolute -bottom-4 -right-3 size-28 opacity-20" /><span className="sticker relative size-12 bg-white/20 backdrop-blur-sm"><C.icon className="size-6" /></span></div>;
}
function Facts({ p }: { p: Pick<Place, "address" | "opening_hours" | "price_range" | "phone" | "lat" | "lng" | "name"> & { rating?: number | null } }) {
  return <div className="mt-2 grid gap-1 text-sm text-muted">{p.address && <span className="flex gap-1.5"><MapPin className="mt-0.5 size-3.5 shrink-0" />{p.address}</span>}{p.opening_hours && <span className="flex gap-1.5"><Clock className="mt-0.5 size-3.5 shrink-0" /><span className="line-clamp-2">{p.opening_hours}</span></span>}{p.phone && <a className="flex gap-1.5 hover:text-primary" href={`tel:${p.phone.split(";")[0].replace(/[^+\d]/g, "")}`}><Phone className="mt-0.5 size-3.5 shrink-0" />{p.phone}</a>}{(p.price_range || p.rating) && <span className="flex gap-3">{p.rating ? <span className="flex items-center gap-1 font-semibold text-ink"><Star className="size-3.5 fill-sun text-sun" />{Number(p.rating).toFixed(1)}</span> : null}{p.price_range}</span>}</div>;
}
function Links({ p }: { p: Pick<Place, "website" | "booking_url" | "source_url" | "name" | "address" | "lat" | "lng"> }) {
  const { t } = useI18n(), a = "inline-flex items-center gap-1 font-medium text-primary";
  return <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">{safeUrl(p.booking_url) && <a className={a} href={safeUrl(p.booking_url)} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" />{t("Rezervasyon", "Book")}</a>}{safeUrl(p.website) && <a className={a} href={safeUrl(p.website)} target="_blank" rel="noreferrer"><ExternalLink className="size-3.5" />{t("Web sitesi", "Website")}</a>}<a className={a} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.address || (p.lat ? `${p.lat},${p.lng}` : "")}`)}`} target="_blank" rel="noreferrer"><Star className="size-3.5" />{t("Puan ve yorumlar", "Ratings and reviews")}</a></div>;
}
function PlaceCard({ p, favs, uid, onEdit, onPlan }: { p: Place; favs: Favorite[]; uid: string; onEdit: () => void; onPlan: () => void }) {
  const { t, l } = useI18n(), { trip } = useTrip(), confirm = useConfirm(), mine = favs.some((f) => f.user_id === uid), C = PLACE_CATS[p.category] ?? PLACE_CATS.other;
  return (
    <li className="flex flex-col overflow-hidden rounded-panel border bg-surface"><Photo p={p} /><div className="flex flex-1 flex-col p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3>{p.name}</h3><p className="flex items-center gap-1 text-sm text-muted"><C.icon className="size-3.5" />{C[l]}{p.visited && <Badge tone="good" className="ml-1.5"><Check />{t("Gidildi", "Visited")}</Badge>}</p></div><div className="flex"><button aria-pressed={mine} aria-label={`${favs.length || ""} ${mine ? t("Favorilerden çıkar", "Remove favourite") : t("Favorilere ekle", "Add to favourites")}`.trim()} onClick={() => void act(mine ? sb().from("place_favorites").delete().eq("place_id", p.id).eq("user_id", uid) : sb().from("place_favorites").insert({ place_id: p.id, trip_id: trip.id }), ["place_favorites"])} className="flex h-9 items-center gap-1 rounded-lg px-2 hover:bg-raised"><Heart className={cn("size-5", mine ? "fill-accent text-accent" : "text-muted")} />{favs.length > 0 && <span className="num text-sm">{favs.length}</span>}</button><Menu label={t(`${p.name} için işlemler`, `Actions for ${p.name}`)} actions={[{ label: t("Düzenle", "Edit"), icon: Pencil, onSelect: onEdit }, { label: p.visited ? t("Gidilmedi yap", "Mark as not visited") : t("Gidildi olarak işaretle", "Mark as visited"), icon: Check, onSelect: () => void act(sb().from("places").update({ visited: !p.visited }).eq("id", p.id), ["places"]) }, { label: t("Haritada aç", "Open in maps"), icon: MapPin, onSelect: () => window.open(mapsUrl(p), "_blank", "noreferrer") }, { label: t("Sil", "Delete"), icon: Trash2, danger: true, onSelect: async () => { if (await confirm({ title: t(`${p.name} silinsin mi?`, `Delete ${p.name}?`), action: t("Sil", "Delete") })) await act(sb().from("places").delete().eq("id", p.id), ["places"]); } }]} /></div></div>
      <Facts p={p} />{p.notes && <p className="mt-2 whitespace-pre-wrap text-sm">{p.notes}</p>}<Links p={p} /><div className="mt-auto pt-3"><Button size="sm" variant="outline" onClick={onPlan}><CalendarPlus />{t("Programa ekle", "Add to programme")}</Button></div></div></li>
  );
}
function Discover({ saved, cities }: { saved: Place[]; cities: { id: string; city: string; lat: number | null; lng: number | null }[] }) {
  const { trip } = useTrip(), { t, l } = useI18n(), [cat, setCat] = useState("restaurant"), [city, setCity] = useState(""), [radius, setRadius] = useState("5000"), [q, setQ] = useState(""), [res, setRes] = useState<{ places: Hit[] } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const at = cities.find((c) => c.id === city) ?? cities[0], have = useMemo(() => new Set(saved.map((p) => p.source_id)), [saved]);
  async function search(c = cat, name = "") {
    if (!at) return;
    setCat(c); setBusy(true); setError(null);
    try {
      if (name) { const r = await api<{ hits: { label: string; detail: string; lat: number; lng: number }[] }>(`/api/geo?l=${l}&q=${encodeURIComponent(`${name} ${at.city}`)}&lat=${at.lat}&lng=${at.lng}`); setRes({ places: r.hits.map((h) => ({ source: "osm", source_id: `geo/${h.lat},${h.lng}`, source_url: `https://www.openstreetmap.org/?mlat=${h.lat}&mlon=${h.lng}#map=17/${h.lat}/${h.lng}`, name: h.label, category: "other", address: h.detail, lat: h.lat, lng: h.lng, opening_hours: null, price_range: null, website: null, booking_url: null, phone: null, photo_url: null, photo_credit: null })) }); }
      else setRes(await api<{ places: Hit[] }>(`/api/places?lat=${at.lat}&lng=${at.lng}&category=${c}&radius=${radius}&l=${l}`));
    } catch (e) { setRes(null); setError(explain((e as Error).message)); }
    setBusy(false);
  }
  if (!at) return <Empty icon={MapPin} title={t("Önce bir şehir seçin", "Choose a city first")} body={t("Mekân aramak için Şehirler bölümünden konumu bilinen bir şehir ekleyin.", "Add a city with a known location under Destinations to search for places.")} />;
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void search(cat, q.trim()); }} className="mb-3 flex flex-wrap gap-2"><Input type="search" aria-label={t("Mekân adıyla ara", "Search by name")} className="min-w-48 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Mekân adıyla ara", "Search by name")} />{cities.length > 1 && <select aria-label={t("Şehir", "City")} value={at.id} onChange={(e) => setCity(e.target.value)} className="h-11 rounded-control border bg-surface px-3 text-sm">{cities.map((c) => <option key={c.id} value={c.id}>{c.city}</option>)}</select>}<select aria-label={t("Uzaklık", "Distance")} value={radius} onChange={(e) => setRadius(e.target.value)} className="h-11 rounded-control border bg-surface px-3 text-sm">{[2, 5, 10, 25].map((k) => <option key={k} value={k * 1000}>{k} km</option>)}</select><Button type="submit" busy={busy}>{t("Ara", "Search")}</Button></form>
      <div className="scroll-x mb-5 flex gap-2">{Object.entries(PLACE_CATS).filter(([k]) => !["other", "airport"].includes(k)).map(([k, C]) => <Chip key={k} on={cat === k && !!res && !q} onClick={() => { setQ(""); void search(k); }}><C.icon className="size-4" />{C[l]}</Chip>)}</div>
      {busy ? <Loading /> : error ? <Empty icon={MapPinned} title={t("Mekânlar alınamadı", "Could not load places")} body={error}><Button onClick={() => void search(cat, q.trim())}>{t("Tekrar dene", "Try again")}</Button></Empty> : !res ? <Empty icon={Search} title={t(`${at.city} çevresini keşfet`, `Explore around ${at.city}`)} body={t("Bir kategori seç. Sonuçlar OpenStreetMap'teki gerçek kayıtlardan gelir.", "Choose a category. Results are real OpenStreetMap entries.")} /> : !res.places.length ? <Empty icon={MapPinned} title={t("Sonuç yok", "No results")} body={t("Uzaklığı artır ya da başka bir kategori seç.", "Widen the distance or pick another category.")} /> : <>
        <p className="mb-3 text-sm text-muted">{t(`${res.places.length} mekân. Kaynak: OpenStreetMap katkıcıları. Saat ve telefonu gitmeden önce doğrula.`, `${res.places.length} places. Source: OpenStreetMap contributors. Check hours and phone numbers before you go.`)}</p>
        <ul className="grid gap-4 sm:grid-cols-2">{res.places.map((p) => <li key={p.source_id} className="flex flex-col overflow-hidden rounded-panel border bg-surface"><Photo p={p} /><div className="flex flex-1 flex-col p-4"><h3>{p.name}</h3><p className="text-sm text-muted">{[p.detail, p.lat && p.lng && at.lat && at.lng ? t(`merkeze ${haversine({ lat: at.lat, lng: at.lng }, { lat: p.lat, lng: p.lng }).toFixed(1)} km`, `${haversine({ lat: at.lat, lng: at.lng }, { lat: p.lat, lng: p.lng }).toFixed(1)} km from the centre`) : ""].filter(Boolean).join(", ")}</p><Facts p={p} /><Links p={p} /><div className="mt-auto pt-3">{have.has(p.source_id) ? <Badge tone="good"><Check />{t("Listenizde", "In your list")}</Badge> : <Button size="sm" onClick={() => { const { detail: _d, ...row } = p; void act(sb().from("places").insert({ ...row, trip_id: trip.id }), ["places"], t("Listeye eklendi", "Added to the list")); }}><Plus />{t("Listeye ekle", "Add to list")}</Button>}</div></div></li>)}</ul></>}
    </>
  );
}
