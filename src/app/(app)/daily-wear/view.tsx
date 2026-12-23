"use client";

import { ChevronLeft, ChevronRight, Plus, Repeat2, Shirt, Trash2, Wind } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToBasket, decideAfterWear, logWear, removeWear } from "@/app/actions";
import { ItemPhoto } from "@/components/garment";
import { useAction } from "@/components/hooks";
import { ItemPicker, OutfitStrip, WearMeter } from "@/components/items";
import { Button, buttonClass, LinkButton } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Badge, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui/layout";
import { categoryLabel, isSingleUse, STATUS_META, WEARABLE_STATUSES } from "@/lib/constants";
import { addDays, formatDay, relativeDay } from "@/lib/date";
import type { AfterWear, DailyOutfit, ItemView, Plan } from "@/lib/types";

const AFTER: Record<AfterWear, string> = { reuse: "Dipakai lagi", airing: "Diangin-anginkan", laundry: "Ke keranjang" };
type Props = { today: string; day: string; items: ItemView[]; outfit: DailyOutfit | null; plan: Plan | null; recent: DailyOutfit[]; startPicking: boolean };

export function DailyWear({ today, day, items, outfit, plan, recent, startPicking }: Props) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [picking, setPicking] = useState(startPicking);
  const isToday = day === today;
  const worn = items.filter((i) => i.status === "WORN");
  const airing = items.filter((i) => i.status === "AIRING");
  const overdue = items.filter((i) => i.status === "STORED" && i.wear_count >= i.limit);
  const usable = plan?.items.filter((i) => WEARABLE_STATUSES.includes(i.status!) && !i.archived) ?? [];
  const showPlan = plan && !plan.used_at && usable.length > 0;

  return (
    <>
      <PageHeader title="Daily Wear" description="Catat apa yang dipakai, lalu putuskan langkah berikutnya." actions={<Button onClick={() => setPicking(true)}><Plus /> {outfit ? "Tambah pakaian" : "Pilih outfit"}</Button>} />
      <div className="mb-4 flex items-center gap-1">
        <Link href={`/daily-wear?date=${addDays(day, -1)}`} className={buttonClass({ variant: "ghost", size: "icon" })} aria-label="Hari sebelumnya"><ChevronLeft /></Link>
        <label className="min-w-0 flex-1 text-center sm:flex-none">
          <span className="block text-sm font-semibold sm:min-w-56">{formatDay(day, "long")}</span>
          <input type="date" aria-label="Pilih tanggal" className="text-xs text-ink-2" max={today} value={day} onChange={(e) => e.target.value && router.push(`/daily-wear?date=${e.target.value}`)} />
        </label>
        {isToday ? <span className="size-11" /> : <Link href={`/daily-wear?date=${addDays(day, 1)}`} className={buttonClass({ variant: "ghost", size: "icon" })} aria-label="Hari berikutnya"><ChevronRight /></Link>}
        {!isToday && <LinkButton href="/daily-wear" variant="secondary" size="sm">Hari ini</LinkButton>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="grid min-w-0 gap-4">
          {showPlan && (
            <Card title={plan.name || "Outfit yang direncanakan"} description={usable.length < plan.items.length ? "Yang tidak tersedia akan dilewati." : undefined}
              action={<Button size="sm" loading={pending} onClick={() => run(() => logWear({ date: day, item_ids: usable.map((i) => i.item_id!), request_id: crypto.randomUUID(), plan_id: plan.id }))}>Konfirmasi dipakai</Button>}>
              <OutfitStrip items={plan.items.map((i) => ({ ...i, available: usable.includes(i) }))} />
            </Card>
          )}
          <Card title={isToday ? "Dipakai hari ini" : `Dipakai ${relativeDay(day, today)}`} description={outfit?.notes ?? undefined} action={outfit && <Badge>{outfit.items.length} pakaian</Badge>}>
            {!outfit ? (
              <EmptyState compact icon={Shirt} title="Belum ada yang dicatat" action={<Button variant="secondary" onClick={() => setPicking(true)}>Pilih outfit</Button>} />
            ) : (
              <ul className="divide-y divide-line">
                {outfit.items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2.5">
                    <ItemPhoto item={i} className="w-14 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{i.item_id ? <Link href={`/closet/${i.item_id}`} className="hover:underline">{i.item_name}</Link> : i.item_name}</p>
                      <p className="text-xs text-ink-2">{categoryLabel(i.category)}{i.times > 1 && `, ${i.times} kali hari itu`}{i.after_wear && `. ${AFTER[i.after_wear]}`}{!i.item_id && ". Sudah dihapus dari lemari"}</p>
                    </div>
                    {i.item_id && <>
                      {!isSingleUse(i.category) && WEARABLE_STATUSES.includes(i.status!) && (
                        <ConfirmButton variant="ghost" size="icon" aria-label={`Catat ${i.item_name} dipakai ulang`} title="Catat pemakaian ulang?" confirmLabel="Catat dipakai ulang" pending={pending}
                          description={`"${i.item_name}" sudah tercatat pada tanggal ini. Lanjutkan hanya jika memang dipakai lagi secara terpisah; hitungan pemakaian bertambah satu.`}
                          onConfirm={() => run(() => logWear({ date: day, item_ids: [i.item_id!], repeat_ids: [i.item_id!], request_id: crypto.randomUUID() }))}><Repeat2 /></ConfirmButton>
                      )}
                      <ConfirmButton variant="ghost" size="icon" aria-label={`Hapus ${i.item_name} dari catatan`} title="Hapus catatan pemakaian ini?" confirmLabel="Hapus catatan" danger pending={pending}
                        description={`Satu pemakaian "${i.item_name}" dihapus dan hitungannya dikurangi.`} onConfirm={() => run(() => removeWear(i.id))}><Trash2 /></ConfirmButton>
                    </>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="grid min-w-0 gap-4">
          <Card title="Setelah dipakai" description="Tentukan nasib setiap pakaian. Pakaian tidak otomatis kembali bersih." action={worn.length > 1 && <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => decideAfterWear(worn.map((i) => i.id), "laundry"))}>Semua ke keranjang</Button>}>
            {worn.length === 0 ? <p className="text-sm text-ink-2">Tidak ada pakaian yang menunggu keputusan.</p> : (
              <ul className="divide-y divide-line">
                {worn.map((i) => (
                  <DecisionRow key={i.id} item={i}>
                    {!isSingleUse(i.category) && <>
                      <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => decideAfterWear([i.id], "reuse"))}>Masih layak</Button>
                      <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => decideAfterWear([i.id], "airing"))}>Angin-anginkan</Button>
                    </>}
                    <Button size="sm" variant={i.wear_count >= i.limit ? "primary" : "secondary"} disabled={pending} onClick={() => run(() => decideAfterWear([i.id], "laundry"))}>Ke keranjang</Button>
                  </DecisionRow>
                ))}
              </ul>
            )}
          </Card>
          {airing.length > 0 && (
            <Card title={<span className="inline-flex items-center gap-2"><Wind className="size-4" aria-hidden /> Sedang diangin-anginkan</span>}>
              <ul className="divide-y divide-line">
                {airing.map((i) => (
                  <DecisionRow key={i.id} item={i}>
                    <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => decideAfterWear([i.id], "reuse"))}>Selesai, simpan</Button>
                    <Button size="sm" variant={i.wear_count >= i.limit ? "primary" : "secondary"} disabled={pending} onClick={() => run(() => decideAfterWear([i.id], "laundry"))}>Ke keranjang</Button>
                  </DecisionRow>
                ))}
              </ul>
            </Card>
          )}
          {overdue.length > 0 && (
            <Card title="Di lemari, tapi perlu dicuci" description="Sudah mencapai batas pemakaian." action={overdue.length > 1 && <Button size="sm" disabled={pending} onClick={() => run(() => addToBasket(overdue.map((i) => i.id), "Mencapai batas pemakaian"))}>Semua ke keranjang</Button>}>
              <ul className="divide-y divide-line">
                {overdue.map((i) => <DecisionRow key={i.id} item={i}><Button size="sm" disabled={pending} onClick={() => run(() => addToBasket([i.id], "Mencapai batas pemakaian"))}>Ke keranjang</Button></DecisionRow>)}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {recent.length > 0 && (
        <Card title="Dua minggu terakhir" className="mt-4">
          <ul className="grid gap-x-8 gap-y-5 md:grid-cols-2">
            {recent.map((o) => (
              <li key={o.id} className="min-w-0">
                <Link href={`/daily-wear?date=${o.date}`} className="mb-2 inline-block text-sm font-medium hover:underline">{formatDay(o.date, "short")}</Link>
                <OutfitStrip items={o.items} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      {picking && <WearDialog day={day} today={today} items={items} recorded={outfit?.items.map((i) => i.item_id) ?? []} notes={outfit?.notes ?? ""} onClose={() => setPicking(false)} />}
    </>
  );
}

function DecisionRow({ item, children }: { item: ItemView; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      <ItemPhoto item={item} className="w-14 shrink-0 self-start" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><Link href={`/closet/${item.id}`} className="text-sm font-medium hover:underline">{item.name}</Link><StatusBadge status={item.status} /></div>
        <WearMeter count={item.wear_count} limit={item.limit} className="mt-1.5 max-w-48" />
        {item.wear_count >= item.limit && <p className="mt-1 text-xs text-danger">Batas tercapai, disarankan dicuci.</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">{children}</div>
      </div>
    </li>
  );
}

function WearDialog({ day, today, items, recorded, notes: initialNotes, onClose }: { day: string; today: string; items: ItemView[]; recorded: (string | null)[]; notes: string; onClose: () => void }) {
  const { run, pending } = useAction();
  const [selected, setSelected] = useState<string[]>([]);
  const [notes, setNotes] = useState(initialNotes);
  // Satu id per pembukaan dialog: menekan simpan berkali-kali tetap satu pencatatan.
  const [requestId] = useState(() => crypto.randomUUID());
  const blocked = (i: ItemView) =>
    recorded.includes(i.id) ? "Sudah dicatat" : !WEARABLE_STATUSES.includes(i.status) ? STATUS_META[i.status].label : isSingleUse(i.category) && i.wear_count > 0 ? "Sekali pakai, perlu dicuci" : null;
  return (
    <Dialog open wide onClose={onClose} title={day === today ? "Outfit hari ini" : `Outfit ${formatDay(day, "short")}`} description="Pilih semua yang dipakai."
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button disabled={!selected.length} loading={pending} onClick={() => run(() => logWear({ date: day, item_ids: selected, notes, request_id: requestId }), { onSuccess: onClose })}>Konfirmasi dipakai{selected.length > 0 && ` (${selected.length})`}</Button></>}>
      {items.length === 0 ? <EmptyState compact icon={Shirt} title="Lemari masih kosong" action={<LinkButton href="/closet/new">Tambah pakaian</LinkButton>} /> : <>
        <ItemPicker items={items} selected={selected} onChange={setSelected} blocked={blocked} />
        <Field label="Catatan" optional className="mt-2">{(p) => <Input {...p} maxLength={300} placeholder="mis. rapat kantor" value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </>}
    </Dialog>
  );
}
