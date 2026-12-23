import "server-only";
import type { z } from "zod";
import { STAGE_LABEL, type Stage } from "@/lib/constants";
import { laundrySchedule } from "@/lib/schedule";
import type { BasketEntry, Batch, WashRecord } from "@/lib/types";
import { advanceSchema, batchSchema } from "@/lib/validation";
import { getDb, newId, nowIso } from "../db";
import { AppError } from "../errors";
import { getItem, setStatus } from "./items";
import { getSettings } from "./settings";

const ENTRY_SQL = `
  SELECT l.id, l.batch_id, l.item_id, i.name AS item_name, i.category, i.color, i.photo_id, l.laundry_group, l.reason, l.added_at
  FROM laundry_items l JOIN clothing_items i ON i.id = l.item_id WHERE l.closed_at IS NULL`;

export const basket = () => getDb().prepare(`${ENTRY_SQL} AND l.batch_id IS NULL ORDER BY l.added_at`).all() as BasketEntry[];
export function activeBatches(): Batch[] {
  const batches = getDb().prepare(`SELECT * FROM laundry_batches WHERE stage != 'DONE' ORDER BY created_at`).all() as Batch[];
  const entries = getDb().prepare(`${ENTRY_SQL} AND l.batch_id IS NOT NULL ORDER BY l.added_at`).all() as (BasketEntry & { batch_id: string })[];
  return batches.map((b) => ({ ...b, items: entries.filter((e) => e.batch_id === b.id) }));
}

export function schedule(now = new Date()) {
  const s = getSettings();
  const last = getDb().prepare(`SELECT MAX(washing_at) AS at FROM laundry_batches`).get() as { at: string | null };
  // Pencucian yang sudah disiapkan tetapi belum dimulai juga masih menunggu.
  const waiting = getDb().prepare(`SELECT 1 FROM clothing_items WHERE status = 'LAUNDRY' LIMIT 1`).get();
  return laundrySchedule({
    days: s.laundry_days, time: s.laundry_time, tz: s.timezone, now, since: s.schedule_changed_at,
    lastWashStartedAt: last.at, hasLaundry: Boolean(waiting),
  });
}

export function removeFromBasket(entryIds: string[]) {
  const db = getDb();
  for (const id of entryIds) {
    const row = db.prepare(`SELECT * FROM laundry_items WHERE id = ? AND closed_at IS NULL`).get(id) as { item_id: string; batch_id: string | null; prev_status: "WORN" } | undefined;
    if (!row) continue;
    if (row.batch_id) throw new AppError("Pakaian ini sudah masuk proses cuci.");
    db.prepare(`DELETE FROM laundry_items WHERE id = ?`).run(id);
    setStatus(getItem(row.item_id), row.prev_status, "Dikeluarkan dari keranjang");
  }
}

export function createBatch(raw: z.input<typeof batchSchema>): string {
  const { entry_ids, notes } = batchSchema.parse(raw);
  const db = getDb();
  const id = newId();
  const t = nowIso();
  db.prepare(`INSERT INTO laundry_batches (id, stage, notes, created_at, updated_at) VALUES (?, 'READY_TO_WASH', ?, ?, ?)`).run(id, notes, t, t);
  const move = db.prepare(`UPDATE laundry_items SET batch_id = ?, updated_at = ? WHERE id = ? AND batch_id IS NULL AND closed_at IS NULL`);
  for (const e of entry_ids) {
    if (move.run(id, t, e).changes === 0) throw new AppError("Sebagian pakaian sudah tidak ada di keranjang. Muat ulang halaman ini.");
  }
  return id;
}

export function cancelBatch(id: string) {
  const db = getDb();
  const batch = db.prepare(`SELECT stage FROM laundry_batches WHERE id = ?`).get(id) as { stage: Stage } | undefined;
  if (!batch) throw new AppError("Proses cuci tidak ditemukan.");
  if (batch.stage !== "READY_TO_WASH") throw new AppError("Proses yang sudah dimulai tidak bisa dibatalkan. Gunakan Urungkan bila salah menekan tombol.");
  db.prepare(`UPDATE laundry_items SET batch_id = NULL, updated_at = ? WHERE batch_id = ?`).run(nowIso(), id);
  db.prepare(`DELETE FROM laundry_batches WHERE id = ?`).run(id);
}

const NEXT: Record<Exclude<Stage, "DONE">, Stage[]> = {
  READY_TO_WASH: ["WASHING"],
  WASHING: ["DRYING"],
  DRYING: ["IRONING", "DONE"],
  IRONING: ["DONE"],
};

/** `from` harus sama dengan tahap saat ini, jadi klik ganda tidak melompati tahap. */
export function advanceBatch(raw: z.input<typeof advanceSchema>): number {
  const { batch_id, from, to, notes } = advanceSchema.parse(raw);
  const db = getDb();
  const batch = db.prepare(`SELECT * FROM laundry_batches WHERE id = ?`).get(batch_id) as Batch | undefined;
  if (!batch) throw new AppError("Proses cuci tidak ditemukan.");
  if (batch.stage !== from) throw new AppError(`Proses ini sudah di tahap ${STAGE_LABEL[batch.stage]}.`);
  if (!NEXT[from].includes(to)) throw new AppError(`Tahap ${STAGE_LABEL[from]} tidak bisa langsung ke ${STAGE_LABEL[to]}.`);

  const t = nowIso();
  const column = { WASHING: "washing_at", DRYING: "drying_at", IRONING: "ironing_at", DONE: "done_at" }[to];
  db.prepare(`UPDATE laundry_batches SET stage = ?, ${column} = ?, notes = COALESCE(?, notes), updated_at = ? WHERE id = ?`).run(to, t, notes, t, batch_id);
  const entries = db.prepare(`SELECT id, item_id, laundry_group FROM laundry_items WHERE batch_id = ? AND closed_at IS NULL`).all(batch_id) as { id: string; item_id: string; laundry_group: string }[];
  for (const e of entries) {
    const item = getItem(e.item_id);
    if (to !== "DONE") {
      setStatus(item, to);
      continue;
    }
    db.prepare(
      `INSERT INTO laundry_history (id, batch_id, item_id, item_name, category, laundry_group, wears_before_wash, washed_at, completed_at, duration_minutes, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(newId(), batch_id, item.id, item.name, item.category, e.laundry_group, item.wear_count, batch.washing_at, t,
      Math.round((Date.parse(t) - Date.parse(batch.washing_at!)) / 60000), notes ?? batch.notes, t, t);
    db.prepare(`UPDATE laundry_items SET closed_at = ?, updated_at = ? WHERE id = ?`).run(t, t, e.id);
    setStatus(item, "CLEAN", "Selesai dicuci", "auto", 0);
  }
  return entries.length;
}

export function washRecords(limit = 100): WashRecord[] {
  const db = getDb();
  const batches = db.prepare(`SELECT id, notes FROM laundry_batches WHERE stage = 'DONE' ORDER BY done_at DESC LIMIT ?`).all(limit) as { id: string; notes: string | null }[];
  const rows = db.prepare(
    `SELECT h.*, i.color, i.photo_id FROM laundry_history h LEFT JOIN clothing_items i ON i.id = h.item_id WHERE h.batch_id = ? ORDER BY h.item_name`,
  );
  return batches.flatMap((b) => {
    const items = rows.all(b.id) as (WashRecord["items"][number] & Pick<WashRecord, "washed_at" | "completed_at" | "duration_minutes">)[];
    if (items.length === 0) return [];
    const { washed_at, completed_at, duration_minutes } = items[0];
    return [{ batch_id: b.id, notes: b.notes, washed_at, completed_at, duration_minutes, items }];
  });
}
