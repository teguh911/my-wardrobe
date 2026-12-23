"use client";

import { CalendarClock, Check, History, Plus, ShoppingBasket, Sparkle, Undo2, WashingMachine } from "lucide-react";
import { useState } from "react";
import { addToBasket, advanceBatch, cancelBatch, createBatch, removeFromBasket, saveSettings } from "@/app/actions";
import { DayPicker } from "@/components/day-picker";
import { Countdown, Elapsed } from "@/components/countdown";
import { ItemPhoto } from "@/components/garment";
import { useAction } from "@/components/hooks";
import { ItemPicker, OutfitStrip } from "@/components/items";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { BASKET_REASONS, categoryLabel, LAUNDRY_GROUPS, labelOf, STAGE_LABEL, STAGES, STATUS_META, WEARABLE_STATUSES, type Stage } from "@/lib/constants";
import { dateIn, formatDateTime, formatDay, formatDuration } from "@/lib/date";
import { cn } from "@/lib/format";
import type { LaundrySchedule } from "@/lib/schedule";
import type { BasketEntry, Batch, ItemView, WashRecord } from "@/lib/types";

type Props = { items: ItemView[]; basket: BasketEntry[]; batches: Batch[]; history: WashRecord[]; schedule: LaundrySchedule; tz: string; laundryDays: number[]; laundryTime: string; capacity: number; open: "add" | "start" | null };
const count = (list: string[]) => Object.entries(list.reduce<Record<string, number>>((a, c) => ({ ...a, [c]: (a[c] ?? 0) + 1 }), {}));

export function LaundryView({ items, basket, batches, history, schedule, tz, laundryDays, laundryTime, capacity, open }: Props) {
  const { run, pending } = useAction();
  const [dialog, setDialog] = useState<"add" | "start" | "schedule" | null>(open === "start" && !basket.length ? null : open);
  const [finishing, setFinishing] = useState<Batch | null>(null);
  const close = () => setDialog(null);
  const waiting = basket.length + batches.filter((b) => b.stage === "READY_TO_WASH").reduce((n, b) => n + b.items.length, 0);

  return (
    <>
      <PageHeader title="Laundry" description="Kumpulkan pakaian kotor, lalu cuci sekali seminggu." actions={<>
        <Button variant="secondary" onClick={() => setDialog("add")}><Plus /> Isi keranjang</Button>
        <Button disabled={!basket.length} onClick={() => setDialog("start")}><WashingMachine /> Siapkan cucian</Button>
      </>} />

      <Card className={cn("mb-4", schedule.due && "border-danger")}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <CalendarClock className="hidden size-7 text-ink-2 sm:block" strokeWidth={1.5} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink-2">{schedule.due ? "Waktunya mencuci" : "Jadwal mencuci berikutnya"}</p>
            <p className="text-xl font-semibold tracking-tight">{schedule.due ? `${waiting} pakaian menunggu` : <Countdown at={schedule.nextAt} />}</p>
            <p className="text-sm text-ink-2">{formatDay(schedule.nextDay, "long")}, {laundryTime.replace(":", ".")}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setDialog("schedule")}>Ubah jadwal</Button>
        </div>
      </Card>

      {batches.length > 0 && <div className="mb-4 grid gap-4 lg:grid-cols-2">{batches.map((b) => <BatchCard key={b.id} batch={b} onFinish={() => setFinishing(b)} />)}</div>}

      <Card title="Keranjang cucian" description={basket.length ? `${basket.length} dari ${capacity} pakaian` : undefined} className="mb-4">
        {basket.length === 0 ? (
          <EmptyState compact icon={ShoppingBasket} title="Keranjang kosong">Pakaian masuk ke sini dari Daily Wear, dari My Closet, atau lewat tombol Isi keranjang.</EmptyState>
        ) : LAUNDRY_GROUPS.map((g) => {
          const list = basket.filter((e) => e.laundry_group === g.id);
          return list.length > 0 && (
            <section key={g.id} className="mb-4 last:mb-0">
              <h3 className="mb-1 text-sm font-medium text-ink-2">{g.label} ({list.length})</h3>
              <ul className="grid gap-x-6 md:grid-cols-2">
                {list.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 border-b border-line py-2.5">
                    <ItemPhoto item={e} className="w-12 shrink-0" />
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{e.item_name}</p><p className="text-xs text-ink-2">{e.reason}, sejak {formatDay(dateIn(tz, e.added_at), "short")}</p></div>
                    <Button variant="ghost" size="icon" disabled={pending} aria-label={`Keluarkan ${e.item_name} dari keranjang`} title="Keluarkan dari keranjang" onClick={() => run(() => removeFromBasket([e.id]))}><Undo2 /></Button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </Card>

      <Card title="Riwayat mencuci">
        {history.length === 0 ? <EmptyState compact icon={History} title="Belum ada riwayat">Cucian yang sudah selesai dicatat di sini.</EmptyState> : (
          <ul className="divide-y divide-line">
            {history.map((h) => (
              <li key={h.batch_id}>
                <details className="group">
                  <summary className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 py-3 marker:content-none">
                    <span className="min-w-0 flex-1 basis-48"><span className="block text-sm font-medium group-hover:underline">{formatDay(dateIn(tz, h.washed_at), "long")}</span><span className="block text-xs text-ink-2">{count(h.items.map((i) => categoryLabel(i.category))).map(([c, n]) => `${n} ${c}`).join(", ")}</span></span>
                    <span className="text-xs text-ink-2">{h.duration_minutes !== null && formatDuration(h.duration_minutes)}</span>
                    <Badge>{h.items.length} pakaian</Badge>
                  </summary>
                  <div className="pb-4">{h.notes && <p className="mb-3 text-sm">Catatan: {h.notes}</p>}<p className="mb-2 text-xs text-ink-2">Selesai {formatDateTime(h.completed_at, tz)}</p><OutfitStrip items={h.items} /></div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {dialog === "add" && <AddDialog items={items} onClose={close} />}
      {dialog === "start" && <StartDialog basket={basket} onClose={close} />}
      {dialog === "schedule" && <ScheduleDialog days={laundryDays} time={laundryTime} onClose={close} />}
      {finishing && <FinishDialog batch={finishing} onClose={() => setFinishing(null)} />}
    </>
  );
}

const STARTED: Partial<Record<Stage, "washing_at" | "drying_at" | "ironing_at">> = { WASHING: "washing_at", DRYING: "drying_at", IRONING: "ironing_at" };
function BatchCard({ batch: b, onFinish }: { batch: Batch; onFinish: () => void }) {
  const { run, pending } = useAction();
  const go = (to: "WASHING" | "DRYING" | "IRONING") => run(() => advanceBatch({ batch_id: b.id, from: b.stage as "WASHING", to }));
  const at = STAGES.indexOf(b.stage);
  const since = STARTED[b.stage] && b[STARTED[b.stage]!];
  return (
    <Card title={`${b.items.length} pakaian, ${[...new Set(b.items.map((i) => labelOf(LAUNDRY_GROUPS, i.laundry_group).toLowerCase()))].join(" & ")}`} description={since ? <>{STAGE_LABEL[b.stage]} selama <Elapsed since={since} /></> : "Menunggu mulai dicuci"}>
      <ol className="mb-4 grid grid-cols-5 gap-1" aria-label="Tahap">
        {STAGES.map((s, i) => (
          <li key={s} aria-current={i === at ? "step" : undefined} className="min-w-0">
            <span className={cn("block h-1.5 rounded-full", i <= at ? "bg-accent" : "bg-muted")} />
            <span className={cn("mt-1.5 block text-[0.6875rem] leading-tight sm:text-xs", i === at ? "font-semibold" : "text-ink-2")}>{STAGE_LABEL[s]}</span>
          </li>
        ))}
      </ol>
      <OutfitStrip items={b.items} />
      {b.notes && <p className="mt-3 text-sm text-ink-2">Catatan: {b.notes}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {b.stage === "READY_TO_WASH" && <>
          <Button loading={pending} onClick={() => go("WASHING")}><WashingMachine /> Mulai mencuci</Button>
          <ConfirmButton variant="ghost" pending={pending} title="Batalkan cucian ini?" description="Semua pakaian kembali ke keranjang." confirmLabel="Batalkan cucian" onConfirm={() => run(() => cancelBatch(b.id))}>Batalkan</ConfirmButton>
        </>}
        {b.stage === "WASHING" && <Button loading={pending} onClick={() => go("DRYING")}>Selesai dicuci, jemur</Button>}
        {b.stage === "DRYING" && <><Button loading={pending} onClick={() => go("IRONING")}>Sudah kering, setrika</Button><Button variant="secondary" disabled={pending} onClick={onFinish}>Tanpa setrika, selesai</Button></>}
        {b.stage === "IRONING" && <Button disabled={pending} onClick={onFinish}><Check /> Selesai</Button>}
      </div>
    </Card>
  );
}
function FinishDialog({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const { run, pending } = useAction();
  const [notes, setNotes] = useState(batch.notes ?? "");
  return (
    <Dialog open onClose={onClose} title="Selesaikan cucian" description={`${batch.items.length} pakaian menjadi bersih, hitungan pemakaian kembali ke 0, dan riwayatnya disimpan.`}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button loading={pending} onClick={() => run(() => advanceBatch({ batch_id: batch.id, from: batch.stage as "DRYING", to: "DONE", notes }), { onSuccess: onClose })}><Sparkle /> Selesai, simpan ke lemari</Button></>}>
      <Field label="Catatan" optional>{(p) => <Textarea {...p} maxLength={300} placeholder="mis. ganti deterjen, noda di kerah belum hilang" value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
    </Dialog>
  );
}
function AddDialog({ items, onClose }: { items: ItemView[]; onClose: () => void }) {
  const { run, pending } = useAction();
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState<string>("Sudah dipakai");
  return (
    <Dialog open wide onClose={onClose} title="Masukkan ke keranjang" footer={<>
      <Select aria-label="Alasan" className="flex-1 basis-44" value={reason} onChange={(e) => setReason(e.target.value)} options={BASKET_REASONS.map((r) => ({ id: r, label: r }))} />
      <Button disabled={!selected.length} loading={pending} onClick={() => run(() => addToBasket(selected, reason), { onSuccess: onClose })}>Masukkan{selected.length > 0 && ` (${selected.length})`}</Button></>}>
      <ItemPicker items={items} selected={selected} onChange={setSelected} blocked={(i) => (WEARABLE_STATUSES.includes(i.status) ? null : STATUS_META[i.status].label)} />
    </Dialog>
  );
}
function StartDialog({ basket, onClose }: { basket: BasketEntry[]; onClose: () => void }) {
  const { run, pending } = useAction();
  const groups = LAUNDRY_GROUPS.filter((g) => basket.some((e) => e.laundry_group === g.id));
  const [selected, setSelected] = useState(() => basket.filter((e) => e.laundry_group === groups[0].id).map((e) => e.id));
  const [notes, setNotes] = useState("");
  const used = new Set(basket.filter((e) => selected.includes(e.id)).map((e) => e.laundry_group));
  const mixed = used.has("putih") && used.size > 1;
  const toggle = (ids: string[], on: boolean) => setSelected(on ? [...new Set([...selected, ...ids])] : selected.filter((x) => !ids.includes(x)));
  return (
    <Dialog open wide onClose={onClose} title="Siapkan cucian" description="Pilih yang dicuci bersamaan. Kelompok lain bisa disiapkan sebagai cucian terpisah."
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button disabled={!selected.length} loading={pending} onClick={() => run(() => createBatch({ entry_ids: selected, notes }), { onSuccess: onClose })}>Siapkan {selected.length} pakaian</Button></>}>
      {groups.map((g) => {
        const list = basket.filter((e) => e.laundry_group === g.id);
        const ids = list.map((e) => e.id);
        const all = ids.every((i) => selected.includes(i));
        return (
          <fieldset key={g.id} className="mb-4 min-w-0">
            <legend className="sr-only">{g.label}</legend>
            <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-5 accent-accent" checked={all} onChange={() => toggle(ids, !all)} /> {g.label} ({list.length})</label>
            <div className="grid sm:grid-cols-2">
              {list.map((e) => <label key={e.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg py-1 pl-4 text-sm hover:bg-muted"><input type="checkbox" className="size-5 shrink-0 accent-accent" checked={selected.includes(e.id)} onChange={() => toggle([e.id], !selected.includes(e.id))} /><ItemPhoto item={e} className="w-9 shrink-0" /><span className="min-w-0 truncate">{e.item_name}</span></label>)}
            </div>
          </fieldset>
        );
      })}
      {mixed && <p role="status" className="mb-4 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">Pakaian putih tercampur dengan kelompok lain dan berisiko kelunturan.</p>}
      <Field label="Catatan" optional>{(p) => <Input {...p} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
    </Dialog>
  );
}
function ScheduleDialog({ days: initial, time: initialTime, onClose }: { days: number[]; time: string; onClose: () => void }) {
  const { run, pending } = useAction();
  const [days, setDays] = useState(initial);
  const [time, setTime] = useState(initialTime);
  return (
    <Dialog open onClose={onClose} title="Jadwal mencuci" description="Berulang setiap minggu. Umumnya satu hari sudah cukup."
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button disabled={!days.length || !time} loading={pending} onClick={() => run(() => saveSettings({ laundry_days: days, laundry_time: time }), { onSuccess: onClose })}>Simpan jadwal</Button></>}>
      <DayPicker days={days} onChange={setDays} />
      <Field label="Jam" className="mt-4 max-w-40">{(p) => <Input {...p} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
    </Dialog>
  );
}
