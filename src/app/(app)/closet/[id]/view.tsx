"use client";

import { Archive, ArchiveRestore, ArrowLeft, Check, Pencil, Plus, ShoppingBasket, Trash2, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { addRepair, addToBasket, archiveItem, completeRepair, correctStatus, decideAfterWear, deleteRepair, removeItem } from "@/app/actions";
import { ItemPhoto } from "@/components/garment";
import { useAction } from "@/components/hooks";
import { WearMeter } from "@/components/items";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { Badge, Card, StatusBadge } from "@/components/ui/layout";
import { BASKET_REASONS, categoryLabel, colorOf, CONDITIONS, IN_WASH_STATUSES, isSingleUse, labelOf, LAUNDRY_GROUPS, LOCATIONS, MANUAL_STATUSES, REPAIR_TYPES, STATUS_META, type Status } from "@/lib/constants";
import { dateIn, formatDateTime, formatDay, formatDuration, relativeDay } from "@/lib/date";
import { rupiah } from "@/lib/format";
import type { ItemView, Repair } from "@/lib/types";
import type { statusHistory, washHistory, wearHistory } from "@/server/services/items";

type Props = {
  item: ItemView; repairs: Repair[]; tz: string; today: string;
  wears: ReturnType<typeof wearHistory>; washes: ReturnType<typeof washHistory>; statuses: ReturnType<typeof statusHistory>;
};

export function ItemDetail({ item, wears, washes, statuses, repairs, tz, today }: Props) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [dialog, setDialog] = useState<"status" | "basket" | "repair" | null>(null);
  const close = () => setDialog(null);
  const archived = Boolean(item.archived_at);
  const inWash = IN_WASH_STATUSES.includes(item.status);
  const canBasket = !archived && !inWash && item.status !== "LAUNDRY";
  const facts: [string, ReactNode][] = [
    ["Kategori", `${categoryLabel(item.category)}${item.subcategory ? `, ${item.subcategory}` : ""}`],
    ["Warna", colorOf(item.color).label],
    ["Merek", item.brand],
    ["Ukuran", item.size],
    ["Kondisi", labelOf(CONDITIONS, item.condition)],
    ["Lokasi", labelOf(LOCATIONS, item.location)],
    ["Kelompok cucian", labelOf(LAUNDRY_GROUPS, item.laundry_group)],
    ["Dibeli", item.purchase_date && formatDay(item.purchase_date)],
    ["Harga", item.purchase_price !== null && rupiah(item.purchase_price)],
    ["Terakhir dipakai", item.last_worn ? `${formatDay(item.last_worn)} (${relativeDay(item.last_worn, today)})` : "Belum pernah"],
    ["Terakhir dicuci", item.last_washed_at ? formatDay(dateIn(tz, item.last_washed_at)) : "Belum tercatat"],
    ["Total dipakai", `${item.total_wears} kali`],
  ];

  return (
    <>
      <Link href="/closet" className="mb-4 inline-flex min-h-10 items-center gap-1.5 text-sm text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> My Closet</Link>
      <div className="grid gap-5 lg:grid-cols-[20rem_1fr] lg:items-start">
        <div className="mx-auto w-full max-w-80"><ItemPhoto item={item} alt={item.name} className="rounded-xl" /></div>
        <div className="grid min-w-0 gap-4">
          <div>
            <div className="mb-2 flex flex-wrap gap-1.5"><StatusBadge status={item.status} />{archived && <Badge>Diarsipkan</Badge>}{item.open_repairs > 0 && <Badge tone="clay"><Wrench /> Perlu perbaikan</Badge>}</div>
            <h1 className="text-2xl font-semibold tracking-tight">{item.name}</h1>
            <p className="mt-1 text-sm text-ink-2">{STATUS_META[item.status].description}, sejak {formatDateTime(item.status_changed_at, tz)}</p>
          </div>
          <Card>
            <p className="mb-2 text-sm font-medium">Pemakaian sejak dicuci terakhir</p>
            <WearMeter count={item.wear_count} limit={item.limit} />
            {item.wear_count >= item.limit && canBasket && <p className="mt-2 text-sm text-danger">Sudah mencapai batas. Sebaiknya dicuci sebelum dipakai lagi.</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {canBasket && <Button onClick={() => setDialog("basket")}><ShoppingBasket /> Masukkan ke keranjang</Button>}
              {item.status === "WORN" && !archived && !isSingleUse(item.category) && <>
                <Button variant="secondary" disabled={pending} onClick={() => run(() => decideAfterWear([item.id], "reuse"))}>Masih layak dipakai</Button>
                <Button variant="secondary" disabled={pending} onClick={() => run(() => decideAfterWear([item.id], "airing"))}>Angin-anginkan</Button>
              </>}
              {item.status === "AIRING" && !archived && <Button variant="secondary" disabled={pending} onClick={() => run(() => decideAfterWear([item.id], "reuse"))}>Selesai diangin-anginkan</Button>}
              {(inWash || item.status === "LAUNDRY") && <LinkButton href="/laundry" variant="secondary">Lihat di Laundry</LinkButton>}
              {!archived && !inWash && <Button variant="ghost" onClick={() => setDialog("status")}>Koreksi status</Button>}
            </div>
          </Card>
          <Card title="Detail">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs text-ink-2">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>)}
            </dl>
            {item.notes && <p className="mt-4 border-t border-line pt-4 text-sm whitespace-pre-wrap">{item.notes}</p>}
          </Card>
          <Card title="Perbaikan" action={<Button size="sm" variant="secondary" onClick={() => setDialog("repair")}><Plus /> Tandai perbaikan</Button>}>
            {repairs.length === 0 ? <p className="text-sm text-ink-2">Tidak ada perbaikan yang dicatat.</p> : (
              <ul className="divide-y divide-line">
                {repairs.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{labelOf(REPAIR_TYPES, r.type)} {r.completed_at && <Badge tone="sage" className="ml-1">Selesai</Badge>}</p>
                      <p className="text-xs text-ink-2">{r.description && `${r.description}. `}Dicatat {formatDay(dateIn(tz, r.created_at))}</p>
                    </div>
                    {!r.completed_at && <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => completeRepair(r.id))}><Check /> Selesai</Button>}
                    <Button size="icon" variant="dangerGhost" disabled={pending} aria-label="Hapus catatan perbaikan" onClick={() => run(() => deleteRepair(r.id))}><Trash2 /></Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card title="Riwayat pemakaian"><History empty="Belum pernah dipakai." rows={wears.map((w) => ({ id: w.id, main: formatDay(w.worn_on), side: `ke-${w.wear_number || "–"} dari batas ${w.limit_at_time}${w.session > 1 ? ", dipakai ulang" : ""}` }))} /></Card>
            <Card title="Riwayat pencucian"><History empty="Belum pernah dicuci." rows={washes.map((w) => ({ id: w.id, main: formatDay(dateIn(tz, w.washed_at)), side: `setelah ${w.wears_before_wash} kali dipakai${w.duration_minutes !== null ? `, ${formatDuration(w.duration_minutes)}` : ""}` }))} /></Card>
          </div>
          <Card title="Perubahan status"><History empty="Belum ada." rows={statuses.map((s) => ({ id: s.id, main: `${s.from_status ? `${STATUS_META[s.from_status].label} → ` : ""}${STATUS_META[s.to_status].label}`, side: `${formatDateTime(s.created_at, tz)}${s.note ? `. ${s.note}` : ""}` }))} /></Card>
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/closet/${item.id}/edit`} variant="secondary"><Pencil /> Edit</LinkButton>
            <Button variant="secondary" disabled={pending} onClick={() => run(() => archiveItem(item.id, !archived))}>{archived ? <><ArchiveRestore /> Aktifkan lagi</> : <><Archive /> Arsipkan</>}</Button>
            <ConfirmButton variant="dangerGhost" danger pending={pending} title={`Hapus "${item.name}"?`} confirmLabel="Hapus pakaian"
              description="Data pakaian, catatan perbaikan, dan rencana yang memuatnya ikut terhapus. Riwayat pemakaian dan pencucian tetap ada untuk statistik. Jika hanya sudah tidak dipakai, gunakan Arsipkan."
              onConfirm={() => run(() => removeItem(item.id), { onSuccess: () => { router.replace("/closet"); router.refresh(); } })}><Trash2 /> Hapus</ConfirmButton>
          </div>
        </div>
      </div>
      {dialog === "status" && <StatusDialog item={item} onClose={close} />}
      {dialog === "basket" && <BasketDialog item={item} onClose={close} />}
      {dialog === "repair" && <RepairDialog item={item} onClose={close} />}
    </>
  );
}

function History({ rows, empty }: { rows: { id: string; main: string; side: string }[]; empty: string }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="text-sm text-ink-2">{empty}</p>;
  return (
    <>
      <ul className="divide-y divide-line">{(all ? rows : rows.slice(0, 5)).map((r) => <li key={r.id} className="py-2"><p className="text-sm font-medium">{r.main}</p><p className="text-xs text-ink-2">{r.side}</p></li>)}</ul>
      {rows.length > 5 && <Button variant="ghost" size="sm" className="mt-1 -ml-3" onClick={() => setAll(!all)}>{all ? "Ringkas" : `Lihat semua (${rows.length})`}</Button>}
    </>
  );
}
function StatusDialog({ item, onClose }: { item: ItemView; onClose: () => void }) {
  const { run, pending } = useAction();
  const manual = MANUAL_STATUSES as readonly Status[];
  const [status, setStatus] = useState<(typeof MANUAL_STATUSES)[number]>(manual.includes(item.status) ? (item.status as "CLEAN") : "CLEAN");
  const [count, setCount] = useState(String(item.wear_count));
  const [note, setNote] = useState("");
  const clean = status === "CLEAN";
  return (
    <Dialog open onClose={onClose} title="Koreksi status" description="Gunakan bila catatan tidak sesuai kenyataan. Perubahan tersimpan di riwayat status. Tahap mencuci diatur lewat halaman Laundry."
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button loading={pending} disabled={!clean && count === ""} onClick={() => run(() => correctStatus({ item_id: item.id, status, wear_count: clean ? 0 : Number(count), note }), { onSuccess: onClose })}>Simpan koreksi</Button></>}>
      <div className="grid gap-4">
        <Field label="Status sebenarnya" hint={STATUS_META[status].description}>{(p) => <Select {...p} value={status} onChange={(e) => setStatus(e.target.value as typeof status)} options={MANUAL_STATUSES.map((s) => ({ id: s, label: STATUS_META[s].label }))} />}</Field>
        <Field label="Sudah dipakai berapa kali sejak dicuci" hint={clean ? "Pakaian bersih selalu dihitung dari 0." : undefined}>{(p) => <Input {...p} type="number" min={0} max={1000} inputMode="numeric" disabled={clean} value={clean ? 0 : count} onChange={(e) => setCount(e.target.value)} />}</Field>
        <Field label="Alasan" optional>{(p) => <Input {...p} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
function BasketDialog({ item, onClose }: { item: ItemView; onClose: () => void }) {
  const { run, pending } = useAction();
  const [reason, setReason] = useState<string>(item.wear_count >= item.limit ? "Mencapai batas pemakaian" : item.wear_count ? "Sudah dipakai" : "Lama tersimpan");
  return (
    <Dialog open onClose={onClose} title="Masukkan ke keranjang" description={item.name} footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button loading={pending} onClick={() => run(() => addToBasket([item.id], reason), { onSuccess: onClose })}>Masukkan</Button></>}>
      <Field label="Alasan">{(p) => <Select {...p} value={reason} onChange={(e) => setReason(e.target.value)} options={BASKET_REASONS.map((r) => ({ id: r, label: r }))} />}</Field>
    </Dialog>
  );
}
function RepairDialog({ item, onClose }: { item: ItemView; onClose: () => void }) {
  const { run, pending } = useAction();
  const [type, setType] = useState("jahit");
  const [description, setDescription] = useState("");
  return (
    <Dialog open onClose={onClose} title="Tandai perlu diperbaiki" description={`${item.name}. Selama belum selesai, pakaian ini tidak direkomendasikan.`} footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button loading={pending} onClick={() => run(() => addRepair({ item_id: item.id, type, description }), { onSuccess: onClose })}>Simpan</Button></>}>
      <div className="grid gap-4">
        <Field label="Jenis perbaikan">{(p) => <Select {...p} value={type} onChange={(e) => setType(e.target.value)} options={REPAIR_TYPES} />}</Field>
        <Field label="Keterangan" optional>{(p) => <Input {...p} maxLength={300} placeholder="mis. kancing kedua dari atas" value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
