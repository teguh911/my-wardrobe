"use client";

import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { CATEGORIES, categoryLabel, SLOT_LABEL, SLOT_ORDER, slotOf, STATUS_META, type Slot } from "@/lib/constants";
import { cn } from "@/lib/format";
import type { ItemRef, ItemView } from "@/lib/types";
import { ItemPhoto } from "./garment";
import { Chip, Input } from "./ui/field";
import { EmptyState } from "./ui/layout";

/** Hitungan pemakaian terhadap batasnya. */
export function WearMeter({ count, limit, className }: { count: number; limit: number; className?: string }) {
  const full = count >= limit;
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span className="flex h-1.5 min-w-10 flex-1 gap-0.5" aria-hidden>
        {limit <= 8 ? Array.from({ length: limit }, (_, i) => <span key={i} className={cn("h-full flex-1 rounded-full", i < count ? (full ? "bg-danger" : "bg-accent") : "bg-muted")} />)
          : <span className="relative h-full flex-1 overflow-hidden rounded-full bg-muted"><span className={cn("absolute inset-y-0 left-0 rounded-full", full ? "bg-danger" : "bg-accent")} style={{ width: `${Math.min(100, (count / limit) * 100)}%` }} /></span>}
      </span>
      <span className={cn("text-xs whitespace-nowrap tabular-nums", full ? "font-medium text-danger" : "text-ink-2")}><span className="sr-only">Dipakai </span>{count}/{limit}</span>
    </div>
  );
}

/** Deretan foto kecil satu outfit. */
export function OutfitStrip({ items, className }: { items: (ItemRef & { available?: boolean })[]; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2", className)}>
      {items.map((i, n) => (
        <li key={i.item_id ?? n} className="min-w-0">
          <ItemPhoto item={i} dim={i.available === false} />
          <p className="mt-1 line-clamp-2 text-xs leading-snug">{i.item_name}</p>
          {i.available === false && <p className="text-[0.6875rem] leading-snug text-danger">Tidak tersedia</p>}
        </li>
      ))}
    </ul>
  );
}

/** Pemilih pakaian: dikelompokkan per kategori, dengan alasan bila tidak bisa dipilih. */
export function ItemPicker({ items, selected, onChange, blocked }: { items: ItemView[]; selected: string[]; onChange: (ids: string[]) => void; blocked: (i: ItemView) => string | null }) {
  const [query, setQuery] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [showAll, setShowAll] = useState(false);
  const slots = useMemo(() => SLOT_ORDER.filter((s) => items.some((i) => slotOf(i) === s)), [items]);
  const matching = items.filter((i) => (!slot || slotOf(i) === slot) && i.name.toLowerCase().includes(query.trim().toLowerCase()));
  const hidden = matching.filter((i) => blocked(i) && !selected.includes(i.id)).length;
  const visible = matching.filter((i) => showAll || !blocked(i) || selected.includes(i.id));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-1 bg-surface px-1 pb-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-2" aria-hidden />
          <Input type="search" aria-label="Cari pakaian" placeholder="Cari nama pakaian" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
        </div>
        <div className="mt-2 flex gap-1.5 overflow-x-auto p-0.5">
          <Chip active={!slot} onClick={() => setSlot(null)}>Semua</Chip>
          {slots.map((s) => <Chip key={s} active={slot === s} onClick={() => setSlot(s)}>{SLOT_LABEL[s]}</Chip>)}
        </div>
      </div>
      {visible.length === 0 && <EmptyState compact icon={Search} title="Tidak ada pakaian yang bisa dipilih">{hidden ? "Yang cocok sedang tidak tersedia." : "Coba kata kunci atau kelompok lain."}</EmptyState>}
      {CATEGORIES.map((c) => {
        const group = visible.filter((i) => i.category === c.id);
        if (!group.length) return null;
        return (
          <section key={c.id} className="mb-4">
            <h3 className="mb-2 text-sm font-medium text-ink-2">{categoryLabel(c.id)}</h3>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {group.map((i) => {
                const on = selected.includes(i.id);
                const reason = blocked(i);
                return (
                  <button key={i.id} type="button" aria-pressed={on} disabled={Boolean(reason) && !on} onClick={() => toggle(i.id)} className={cn("relative min-w-0 rounded-xl p-1.5 text-left transition-colors", on ? "bg-accent-soft ring-2 ring-accent" : "hover:bg-muted")}>
                    <ItemPhoto item={i} dim={Boolean(reason)} />
                    {on && <span className="absolute top-2.5 right-2.5 flex size-6 items-center justify-center rounded-full bg-accent text-on-accent"><Check className="size-4" aria-hidden /></span>}
                    <span className="mt-1.5 line-clamp-2 text-xs leading-snug font-medium">{i.name}</span>
                    <span className={cn("block text-[0.6875rem]", i.wear_count >= i.limit && !reason ? "text-danger" : "text-ink-2")}>
                      {reason ?? (i.wear_count >= i.limit ? `Perlu dicuci (${i.wear_count}/${i.limit})` : i.wear_count ? `${STATUS_META[i.status].label}, ${i.wear_count}/${i.limit}` : STATUS_META[i.status].label)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      {hidden > 0 && <button type="button" onClick={() => setShowAll(!showAll)} className="min-h-10 text-sm text-ink-2 underline underline-offset-4 hover:text-ink">{showAll ? "Sembunyikan yang tidak tersedia" : `Tampilkan ${hidden} yang tidak tersedia`}</button>}
    </div>
  );
}
