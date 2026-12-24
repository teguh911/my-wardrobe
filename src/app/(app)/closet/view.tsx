"use client";

import { LayoutGrid, List, Plus, Search, Shirt, SlidersHorizontal, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ItemPhoto } from "@/components/garment";
import { useLocalPref } from "@/components/hooks";
import { WearMeter } from "@/components/items";
import { Swatch } from "@/components/photo-upload";
import { Button, LinkButton } from "@/components/ui/button";
import { Chip, Input, Segmented, Select } from "@/components/ui/field";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui/layout";
import { CATEGORIES, categoryLabel, colorOf, COLORS, READY_STATUSES, STATUS_META, STATUSES } from "@/lib/constants";
import { formatDay } from "@/lib/date";
import { cn } from "@/lib/format";
import type { ItemView } from "@/lib/types";

const SORTS: Record<string, { label: string; fn: (a: ItemView, b: ItemView) => number }> = {
  name: { label: "Nama A–Z", fn: (a, b) => a.name.localeCompare(b.name, "id") },
  "name-desc": { label: "Nama Z–A", fn: (a, b) => b.name.localeCompare(a.name, "id") },
  newest: { label: "Pembelian terbaru", fn: (a, b) => (b.purchase_date ?? "").localeCompare(a.purchase_date ?? "") },
  oldest: { label: "Pembelian terlama", fn: (a, b) => (a.purchase_date ?? "9999").localeCompare(b.purchase_date ?? "9999") },
  most: { label: "Paling sering dipakai", fn: (a, b) => b.total_wears - a.total_wears },
  least: { label: "Paling jarang dipakai", fn: (a, b) => a.total_wears - b.total_wears },
};

export function ClosetView({ items, archived, initialStatus, initialRepair }: { items: ItemView[]; archived: ItemView[]; initialStatus: string; initialRepair: boolean }) {
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [f, setF] = useState({ q: "", category: "", color: "", status: initialStatus, repair: initialRepair });
  const [sort, setSort] = useState("name");
  const [view, setView] = useLocalPref<"grid" | "list">("wardrobe:closet-view", "grid");
  const [filters, setFilters] = useState(Boolean(initialStatus));
  const source = tab === "active" ? items : archived;
  const list = source
    .filter((i) => i.name.toLowerCase().includes(f.q.trim().toLowerCase()) && (!f.category || i.category === f.category) && (!f.color || i.color === f.color) && (!f.status || (f.status === "READY" ? READY_STATUSES.includes(i.status) : i.status === f.status)) && (!f.repair || i.open_repairs > 0 || i.condition === "perlu_diperbaiki"))
    .sort(SORTS[sort].fn);
  const activeFilters = [f.category, f.color, f.status, f.repair].filter(Boolean).length;
  const reset = () => setF({ q: "", category: "", color: "", status: "", repair: false });

  return (
    <>
      <PageHeader title="My Closet" description={`${items.length} pakaian aktif${archived.length ? `, ${archived.length} diarsipkan` : ""}`} actions={<LinkButton href="/closet/new"><Plus /> Tambah pakaian</LinkButton>} />
      {items.length + archived.length === 0 ? (
        <EmptyState icon={Shirt} title="Lemari Anda masih kosong" action={<LinkButton href="/closet/new"><Plus /> Tambah pakaian pertama</LinkButton>}>Data pakaian menjadi dasar semua fitur lain: pemakaian harian, cucian, dan rencana outfit.</EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="relative min-w-48 flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-2" aria-hidden />
              <Input type="search" aria-label="Cari nama pakaian" placeholder="Cari nama pakaian" className="pl-9" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            </div>
            <Button variant="secondary" aria-expanded={filters} onClick={() => setFilters(!filters)}><SlidersHorizontal /> Filter{activeFilters > 0 && ` (${activeFilters})`}</Button>
            <Select aria-label="Urutkan" className="w-auto min-w-40 flex-1 sm:flex-none" value={sort} onChange={(e) => setSort(e.target.value)} options={Object.entries(SORTS).map(([id, s]) => ({ id, label: s.label }))} />
            <Segmented label="Tampilan" value={view} onChange={setView} options={[{ id: "grid", label: <LayoutGrid />, title: "Grid" }, { id: "list", label: <List />, title: "List" }]} />
          </div>
          {filters && (
            <div className="anim-fade mb-3 grid gap-2 sm:grid-cols-4">
              <Select aria-label="Filter kategori" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Semua kategori" options={CATEGORIES} />
              <Select aria-label="Filter warna" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} placeholder="Semua warna" options={COLORS} />
              <Select aria-label="Filter status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} placeholder="Semua status" options={[{ id: "READY", label: "Siap dipakai (bersih & tersimpan)" }, ...STATUSES.map((s) => ({ id: s, label: STATUS_META[s].label }))]} />
              <Button variant="ghost" onClick={reset} disabled={!activeFilters && !f.q}>Hapus filter</Button>
            </div>
          )}
          <div className="mb-5 flex flex-wrap gap-1.5">
            <Chip active={tab === "active"} onClick={() => setTab("active")}>Aktif</Chip>
            <Chip active={tab === "archived"} onClick={() => setTab("archived")}>Arsip ({archived.length})</Chip>
            <Chip active={f.repair} onClick={() => setF({ ...f, repair: !f.repair })}><Wrench className="size-3.5" aria-hidden /> Perlu perbaikan</Chip>
          </div>

          {list.length === 0 ? (
            <EmptyState icon={Search} title={source.length ? "Tidak ada yang cocok" : "Belum ada pakaian di sini"} action={source.length > 0 && <Button variant="secondary" onClick={reset}>Hapus filter</Button>} />
          ) : view === "grid" ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {list.map((i) => (
                <li key={i.id}>
                  <Link href={`/closet/${i.id}`} className="group block h-full rounded-2xl border border-transparent bg-surface p-2.5 shadow-card transition-colors hover:border-line-strong">
                    <ItemPhoto item={i} alt={i.name} />
                    <p className="mt-2.5 line-clamp-2 text-sm leading-snug font-medium group-hover:underline">{i.name}</p>
                    <p className="mb-2 text-xs text-ink-2">{categoryLabel(i.category)}{i.size && `, ${i.size}`}</p>
                    <div className="flex flex-wrap items-center gap-1.5"><StatusBadge status={i.status} />{i.open_repairs > 0 && <Wrench className="size-3.5 text-warn" aria-label="Perlu perbaikan" />}</div>
                    <WearMeter count={i.wear_count} limit={i.limit} className="mt-2.5" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-transparent bg-surface shadow-card">
              {list.map((i) => (
                <li key={i.id}>
                  <Link href={`/closet/${i.id}`} className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/60">
                    <ItemPhoto item={i} className="w-14 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{i.name}</p>
                      <p className="flex items-center gap-1.5 truncate text-xs text-ink-2"><Swatch id={i.color} hex={colorOf(i.color).hex} className="size-3" /> {categoryLabel(i.category)}{i.brand && `, ${i.brand}`}</p>
                    </div>
                    <p className="hidden w-32 text-xs text-ink-2 md:block">{i.purchase_date ? `Dibeli ${formatDay(i.purchase_date)}` : ""}</p>
                    <p className="hidden w-24 text-xs text-ink-2 tabular-nums sm:block">{i.total_wears} kali dipakai</p>
                    <div className={cn("flex w-28 shrink-0 flex-col items-end gap-1.5")}><StatusBadge status={i.status} /><WearMeter count={i.wear_count} limit={i.limit} className="w-full" /></div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
