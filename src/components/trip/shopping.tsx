"use client";
import { Check, Receipt, ShoppingBasket, Trash2 } from "lucide-react";
import { useState } from "react";
import { act, invalidate, useTable } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { useMe } from "@/lib/me";
import { sb } from "@/lib/supabase/client";
import { useTrip } from "@/lib/trip";
import type { ShoppingItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge, Empty, Panel, SectionHead } from "../ui/misc";
import { ExpenseDialog, type ExpenseDraft } from "./expense-dialog";

const IDEAS: [string, string][] = [["Su", "Water"], ["Ekmek", "Bread"], ["Kahvaltılık", "Breakfast food"], ["Meyve", "Fruit"], ["Kahve ve çay", "Coffee and tea"], ["Atıştırmalık", "Snacks"], ["Buz", "Ice"], ["Çöp poşeti", "Bin bags"], ["Bulaşık deterjanı", "Dish soap"], ["Peçete", "Napkins"]];
/** What the group still needs to buy. Whoever buys an item ticks it; bought items become one shared expense in a tap. */
export function Shopping() {
  const { trip, userName } = useTrip(), { uid } = useMe(), { t, l } = useI18n(), { rows } = useTable<ShoppingItem>("shopping_items", { trip_id: trip.id }, { order: "created_at" });
  const [title, setTitle] = useState(""), [qty, setQty] = useState(""), [draft, setDraft] = useState<ExpenseDraft | null>(null);
  const open = rows.filter((x) => !x.done), bought = rows.filter((x) => x.done && !x.expense_id), billed = rows.filter((x) => x.done && x.expense_id), have = new Set(rows.map((x) => x.title.toLocaleLowerCase(l)));
  async function add(e?: React.FormEvent, name = title) {
    e?.preventDefault();
    const list = name.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 30);
    if (!list.length) return;
    if (await act(sb().from("shopping_items").insert(list.map((x) => ({ trip_id: trip.id, title: x.slice(0, 120), qty: list.length === 1 ? qty.trim().slice(0, 40) : "" }))), ["shopping_items"])) { setTitle(""); setQty(""); }
  }
  const tick = (x: ShoppingItem) => act(sb().from("shopping_items").update({ done: !x.done, done_by: x.done ? null : uid, done_at: x.done ? null : new Date().toISOString() }).eq("id", x.id), ["shopping_items"]);
  const bill = () => {
    const mine = bought.filter((x) => x.done_by === uid), list = mine.length ? mine : bought;
    setDraft({
      prefill: { title: t(`Market: ${list.map((x) => x.title).join(", ")}`, `Groceries: ${list.map((x) => x.title).join(", ")}`).slice(0, 160), category: "market", note: list.map((x) => `${x.title}${x.qty ? ` (${x.qty})` : ""}`).join("\n").slice(0, 2000) },
      onSaved: async (id) => { await sb().from("shopping_items").update({ expense_id: id }).in("id", list.map((x) => x.id)); await invalidate("shopping_items"); },
    });
  };
  const Row = ({ x }: { x: ShoppingItem }) => (
    <li className="flex items-center gap-3 p-2.5">
      <button role="checkbox" aria-checked={x.done} aria-label={x.title} onClick={() => void tick(x)} disabled={!!x.expense_id} className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2", x.done ? "border-good bg-good text-bg" : "border-line hover:border-primary")}>{x.done && <Check className="size-4" />}</button>
      <div className="min-w-0 flex-1"><p className={cn("font-medium", x.done && "text-muted line-through")}>{x.title}{x.qty && <span className="ml-2 text-sm font-normal text-muted">{x.qty}</span>}</p>{x.done && x.done_by && <p className="text-[13px] text-muted">{t(`${userName(x.done_by).split(" ")[0]} aldı`, `Bought by ${userName(x.done_by).split(" ")[0]}`)}{x.expense_id && ` · ${t("harcamaya eklendi", "added to expenses")}`}</p>}</div>
      {!x.expense_id && <button aria-label={t(`${x.title} sil`, `Delete ${x.title}`)} onClick={() => void act(sb().from("shopping_items").delete().eq("id", x.id), ["shopping_items"])} className="grid size-9 place-items-center rounded-full text-muted hover:bg-raised hover:text-bad"><Trash2 className="size-4" /></button>}
    </li>
  );
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
      <div>
        <SectionHead title={t("Alışveriş listesi", "Shopping list")} />
        <form onSubmit={add} className="mb-4 flex gap-2"><Input aria-label={t("Ne alınacak?", "What to buy?")} placeholder={t("Örn. su, ekmek, meyve", "e.g. water, bread, fruit")} value={title} maxLength={600} onChange={(e) => setTitle(e.target.value)} className="flex-1" /><Input aria-label={t("Miktar", "Amount")} placeholder={t("Miktar", "Qty")} value={qty} maxLength={40} onChange={(e) => setQty(e.target.value)} className="w-24" /><Button type="submit" disabled={!title.trim()}>{t("Ekle", "Add")}</Button></form>
        {!rows.length && <Empty icon={ShoppingBasket} title={t("Liste boş", "The list is empty")} body={t("Market ve ev ihtiyaçlarını yaz. Kim alırsa işaretler, herkes aynı listeyi görür.", "Add groceries and supplies. Whoever buys an item ticks it; everyone sees the same list.")} />}
        {open.length > 0 && <Panel className="p-1 sm:p-1.5"><ul className="divide-y">{open.map((x) => <Row key={x.id} x={x} />)}</ul></Panel>}
        {bought.length > 0 && <section className="mt-5"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg">{t("Alındı", "Bought")}<Badge tone="good">{bought.length}</Badge></h2><Button size="sm" onClick={bill}><Receipt />{bought.some((x) => x.done_by === uid) ? t("Aldıklarımı harcamaya ekle", "Add what I bought as an expense") : t("Harcamaya ekle", "Add as an expense")}</Button></div><Panel className="p-1 sm:p-1.5"><ul className="divide-y">{bought.map((x) => <Row key={x.id} x={x} />)}</ul></Panel></section>}
        {billed.length > 0 && <details className="mt-5"><summary className="text-sm font-semibold text-muted">{t(`Harcamaya eklenenler (${billed.length})`, `Added to expenses (${billed.length})`)}</summary><Panel className="mt-2 p-1 sm:p-1.5"><ul className="divide-y">{billed.map((x) => <Row key={x.id} x={x} />)}</ul></Panel></details>}
      </div>
      <Panel><h2 className="mb-2 text-lg">{t("Sık alınanlar", "Common items")}</h2><div className="flex flex-wrap gap-2">{IDEAS.map(([a, b]) => t(a, b)).filter((x) => !have.has(x.toLocaleLowerCase(l))).map((x) => <button key={x} onClick={() => void add(undefined, x)} className="h-9 rounded-full border border-dashed px-3 text-sm hover:bg-raised">+ {x}</button>)}</div>
        <p className="mt-4 text-[13px] text-muted">{t("Tutar fişte yazdığı gibi girilir; harcama ekranında fişin fotoğrafını çekerek de doldurabilirsin.", "Enter the amount from the receipt, or snap the receipt in the expense form.")}</p></Panel>
      <ExpenseDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
