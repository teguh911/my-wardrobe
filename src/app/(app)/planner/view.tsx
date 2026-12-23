"use client";

import { CalendarPlus, Dices, Heart, Pencil, Plus, Shirt, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { deletePlan, logWear, savePlan } from "@/app/actions";
import { useAction } from "@/components/hooks";
import { ItemPicker, OutfitStrip } from "@/components/items";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Chip, Field, Input } from "@/components/ui/field";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { READY_STATUSES, STATUS_META } from "@/lib/constants";
import { addDays, formatDay, relativeDay } from "@/lib/date";
import { isRecommendable, recommendOutfit, STYLES, type Style } from "@/lib/recommend";
import type { DailyOutfit, ItemView, Plan } from "@/lib/types";

type Draft = { id?: string; date: string | null; item_ids: string[]; name: string; notes: string; is_favorite: boolean };
type Props = { today: string; items: ItemView[]; plans: Plan[]; favorites: Plan[]; past: DailyOutfit[] };
const ready = (i: ItemView) => READY_STATUSES.includes(i.status);

export function Planner({ today, items, plans, favorites, past }: Props) {
  const { run, pending } = useAction();
  const [draft, setDraft] = useState<Draft | null>(null);
  const tomorrow = addDays(today, 1);
  const days = [...new Set([...Array.from({ length: 7 }, (_, i) => addDays(today, i)), ...plans.map((p) => p.date!)])].sort();
  const open = (o: Partial<Draft>) => setDraft({ date: tomorrow, item_ids: [], name: "", notes: "", is_favorite: false, ...o });
  const edit = (p: Plan) => open({ id: p.id, date: p.date, item_ids: p.items.map((i) => i.item_id!), name: p.name ?? "", notes: p.notes ?? "" });
  const planned = plans.find((p) => p.date === tomorrow);
  // Outfit lama atau favorit hanya membawa pakaian yang kini siap dipakai.
  const availableIds = (ids: (string | null)[]) => ids.filter((id): id is string => items.some((i) => i.id === id && ready(i)));

  return (
    <>
      <PageHeader title="Outfit Planner" description="Rencanakan dari pakaian yang siap dipakai." actions={<><Button variant="secondary" onClick={() => open({ date: null, is_favorite: true })}><Star /> Buat favorit</Button><Button onClick={() => (planned ? edit(planned) : open({}))}>{planned ? <><Pencil /> Ubah rencana besok</> : <><Plus /> Rencanakan besok</>}</Button></>} />
      {items.length === 0 ? <EmptyState icon={Shirt} title="Belum ada pakaian" action={<LinkButton href="/closet/new">Tambah pakaian</LinkButton>}>Isi lemari dulu agar outfit bisa disusun.</EmptyState> : (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="grid min-w-0 gap-4">
            <RandomOutfit items={items} today={today} onPlan={(ids) => open({ item_ids: ids })} onFavorite={(ids) => open({ date: null, is_favorite: true, item_ids: ids })} />
            <Card title="Outfit favorit">
              {favorites.length === 0 ? <EmptyState compact icon={Heart} title="Belum ada favorit">Simpan kombinasi andalan agar mudah dijadwalkan lagi.</EmptyState> : (
                <ul className="divide-y divide-line">
                  {favorites.map((f) => (
                    <li key={f.id} className="py-4 first:pt-0 last:pb-0">
                      <p className="mb-2 text-sm font-medium">{f.name || "Tanpa nama"}</p>
                      <OutfitStrip items={f.items} />
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Button size="sm" variant="secondary" disabled={!f.items.some((i) => i.available)} onClick={() => open({ item_ids: availableIds(f.items.map((i) => i.item_id)), name: f.name ?? "" })}><CalendarPlus /> Jadwalkan</Button>
                        <Button size="sm" variant="ghost" onClick={() => open({ id: f.id, date: null, is_favorite: true, item_ids: f.items.map((i) => i.item_id!), name: f.name ?? "", notes: f.notes ?? "" })}><Pencil /> Edit</Button>
                        <ConfirmButton size="sm" variant="dangerGhost" danger pending={pending} title="Hapus outfit favorit?" description="Pakaiannya tetap ada di lemari." confirmLabel="Hapus favorit" onConfirm={() => run(() => deletePlan(f.id))}><Trash2 /> Hapus</ConfirmButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <Card title="Rencana ke depan">
            <ul className="divide-y divide-line">
              {days.map((d) => {
                const p = plans.find((x) => x.date === d);
                const missing = p && !p.used_at && p.items.some((i) => !i.available);
                return (
                  <li key={d} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="min-w-0 flex-1 text-sm font-medium">{formatDay(d, "short")} <span className="font-normal text-ink-2">{relativeDay(d, today)}{p?.name && `. ${p.name}`}</span></p>
                      {p?.used_at && <Badge tone="sage">Sudah dipakai</Badge>}
                      {!p && <Button size="sm" variant="secondary" onClick={() => open({ date: d })}><Plus /> Rencanakan</Button>}
                    </div>
                    {p && <>
                      <OutfitStrip items={p.used_at ? p.items.map((i) => ({ ...i, available: true })) : p.items} className="mt-2" />
                      {missing && <p className="mt-2 text-xs text-danger">Ada pakaian yang belum siap. Ganti, atau tunggu sampai selesai dicuci.</p>}
                      {p.notes && <p className="mt-2 text-xs text-ink-2">{p.notes}</p>}
                      {!p.used_at && <div className="mt-2 flex flex-wrap gap-1">
                        {d === today && !missing && <Button size="sm" loading={pending} onClick={() => run(() => logWear({ date: today, item_ids: p.items.map((i) => i.item_id!), request_id: crypto.randomUUID(), plan_id: p.id }))}>Konfirmasi dipakai</Button>}
                        <Button size="sm" variant="ghost" onClick={() => edit(p)}><Pencil /> Edit</Button>
                        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => savePlan({ date: null, is_favorite: true, name: p.name, item_ids: p.items.map((i) => i.item_id!) }))}><Star /> Jadikan favorit</Button>
                        <ConfirmButton size="sm" variant="dangerGhost" danger pending={pending} title="Hapus rencana ini?" description={formatDay(d, "long")} confirmLabel="Hapus rencana" onConfirm={() => run(() => deletePlan(p.id))}><Trash2 /> Hapus</ConfirmButton>
                      </div>}
                    </>}
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card title="Pernah digunakan" className="lg:col-span-2">
            {past.length === 0 ? <p className="text-sm text-ink-2">Outfit yang dicatat di Daily Wear akan muncul di sini.</p> : (
              <ul className="grid gap-x-8 gap-y-6 md:grid-cols-2">
                {past.map((o) => {
                  const ids = availableIds(o.items.map((i) => i.item_id));
                  const existing = o.items.flatMap((i) => i.item_id ?? []);
                  return (
                    <li key={o.id} className="min-w-0">
                      <p className="mb-2 text-sm font-medium">{formatDay(o.date, "short")}</p>
                      <OutfitStrip items={o.items} />
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Button size="sm" variant="secondary" disabled={!ids.length} onClick={() => open({ item_ids: ids })}><CalendarPlus /> Rencanakan lagi</Button>
                        <Button size="sm" variant="ghost" disabled={!existing.length} onClick={() => open({ date: null, is_favorite: true, item_ids: existing })}><Star /> Jadikan favorit</Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
      {draft && <PlanDialog draft={draft} today={today} items={items} plans={plans} onClose={() => setDraft(null)} />}
    </>
  );
}

function RandomOutfit({ items, today, onPlan, onFavorite }: { items: ItemView[]; today: string; onPlan: (ids: string[]) => void; onFavorite: (ids: string[]) => void }) {
  const { run, pending } = useAction();
  const [style, setStyle] = useState<Style>("santai");
  const [ids, setIds] = useState<string[]>([]);
  const [missing, setMissing] = useState<string | null>(null);
  // Diambil dari data terbaru, jadi hasil lama hilang begitu pakaiannya tidak lagi siap.
  const result = ids.map((id) => items.find((i) => i.id === id && ready(i))).filter((i): i is ItemView => Boolean(i));
  const valid = result.length > 0 && result.length === ids.length;
  const roll = (s: Style) => {
    const r = recommendOutfit(items, { style: s, today, exclude: ids });
    setIds("items" in r ? r.items.map((i) => i.id) : []);
    setMissing("missing" in r ? r.missing : null);
  };
  return (
    <Card title="Outfit acak" description={`Dari ${items.filter(isRecommendable).length} pakaian yang siap dipakai. Warna dicocokkan, dan yang lama tidak dipakai diutamakan.`}>
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {STYLES.map((s) => <Chip key={s.id} active={style === s.id} onClick={() => { setStyle(s.id); roll(s.id); }}>{s.label}</Chip>)}
        <Button size="sm" className="ml-auto" onClick={() => roll(style)}><Dices /> {valid ? "Acak lagi" : "Acak outfit"}</Button>
      </div>
      {valid && (
        <div key={ids.join()} className="anim-rise">
          <OutfitStrip items={result.map((i) => ({ item_id: i.id, item_name: i.name, category: i.category, color: i.color, photo_id: i.photo_id }))} />
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => logWear({ date: today, item_ids: ids, request_id: crypto.randomUUID() }), { onSuccess: () => setIds([]) })}>Pakai hari ini</Button>
            <Button size="sm" variant="secondary" onClick={() => onPlan(ids)}><CalendarPlus /> Rencanakan</Button>
            <Button size="sm" variant="ghost" onClick={() => onFavorite(ids)}><Star /> Favorit</Button>
          </div>
        </div>
      )}
      {missing && <p role="status" className="text-sm text-ink-2">Belum bisa menyusun outfit {STYLES.find((s) => s.id === style)!.label.toLowerCase()}: tidak ada {missing} yang siap dan cocok. Cuci pakaian atau coba gaya lain.</p>}
    </Card>
  );
}

function PlanDialog({ draft, today, items, plans, onClose }: { draft: Draft; today: string; items: ItemView[]; plans: Plan[]; onClose: () => void }) {
  const { run, pending } = useAction();
  const [d, setD] = useState(draft);
  const fav = d.is_favorite;
  const clash = !fav && d.date && plans.some((p) => p.date === d.date && p.id !== d.id);
  const kept = draft.id ? draft.item_ids : [];
  return (
    <Dialog open wide onClose={onClose} title={fav ? "Outfit favorit" : d.id ? "Edit rencana" : "Rencanakan outfit"}
      footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button disabled={!d.item_ids.length || (!fav && !d.date)} loading={pending} onClick={() => run(() => savePlan(d), { onSuccess: onClose })}>{fav ? "Simpan favorit" : "Simpan rencana"}{d.item_ids.length > 0 && ` (${d.item_ids.length})`}</Button></>}>
      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        {!fav && <Field label="Tanggal" hint={clash ? "Tanggal ini sudah punya rencana; menyimpan akan menggantinya." : undefined}>{(p) => <Input {...p} type="date" min={today} value={d.date ?? ""} onChange={(e) => setD({ ...d, date: e.target.value || null })} />}</Field>}
        <Field label="Nama outfit" optional>{(p) => <Input {...p} maxLength={80} placeholder="mis. Kantor santai" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />}</Field>
      </div>
      <ItemPicker items={items} selected={d.item_ids} onChange={(item_ids) => setD({ ...d, item_ids })} blocked={(i) => (fav || ready(i) || kept.includes(i.id) ? null : STATUS_META[i.status].label)} />
      <Field label="Catatan" optional className="mt-2">{(p) => <Input {...p} maxLength={300} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />}</Field>
    </Dialog>
  );
}
