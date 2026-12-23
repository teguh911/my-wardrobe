import "server-only";
import type { z } from "zod";
import { effectiveLimit, IN_WASH_STATUSES, isSingleUse, STATUS_META, type Status } from "@/lib/constants";
import type { Item, ItemView } from "@/lib/types";
import { itemSchema, manualStatusSchema } from "@/lib/validation";
import { getDb, newId, nowIso } from "../db";
import { AppError } from "../errors";
import { getSettings } from "./settings";

const VIEW_SQL = `
  SELECT i.*,
    (SELECT COUNT(*) FROM wear_logs w WHERE w.item_id = i.id) AS total_wears,
    (SELECT MAX(worn_on) FROM wear_logs w WHERE w.item_id = i.id) AS last_worn,
    (SELECT MAX(completed_at) FROM laundry_history h WHERE h.item_id = i.id) AS last_washed_at,
    (SELECT COUNT(*) FROM clothing_repairs r WHERE r.item_id = i.id AND r.completed_at IS NULL) AS open_repairs
  FROM clothing_items i`;
const withLimit = (rows: unknown[]) => {
  const { default_limits } = getSettings();
  return (rows as ItemView[]).map((r) => ({ ...r, limit: effectiveLimit(r, default_limits) }));
};

export const listItems = (opts: { archived?: boolean } = {}): ItemView[] =>
  withLimit(getDb().prepare(`${VIEW_SQL} WHERE i.archived_at IS ${opts.archived ? "NOT NULL" : "NULL"} ORDER BY i.name COLLATE NOCASE`).all());
export const getItemView = (id: string): ItemView | null => withLimit(getDb().prepare(`${VIEW_SQL} WHERE i.id = ?`).all(id))[0] ?? null;
export function getItem(id: string): Item {
  const item = getDb().prepare(`SELECT * FROM clothing_items WHERE id = ?`).get(id) as Item | undefined;
  if (!item) throw new AppError("Pakaian tidak ditemukan. Mungkin sudah dihapus.");
  return item;
}
export const limitOf = (item: Item) => effectiveLimit(item, getSettings().default_limits);

/** Satu-satunya jalur perubahan status; selalu tercatat di status_logs. */
export function setStatus(item: Item, to: Status, note: string | null = null, source: "auto" | "manual" = "auto", wearCount = item.wear_count) {
  const t = nowIso();
  getDb()
    .prepare(`UPDATE clothing_items SET status = ?, wear_count = ?, updated_at = ?, status_changed_at = CASE WHEN status = ? THEN status_changed_at ELSE ? END WHERE id = ?`)
    .run(to, wearCount, t, to, t, item.id);
  if (item.status !== to || source === "manual") {
    getDb()
      .prepare(`INSERT INTO status_logs (id, item_id, from_status, to_status, source, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(newId(), item.id, item.status, to, source, note, t);
  }
}

export function insertItem(input: z.output<typeof itemSchema>, status: "CLEAN" | "LAUNDRY"): string {
  const id = newId();
  const t = nowIso();
  const row = { ...input, max_wears: isSingleUse(input.category) ? null : input.max_wears, id, status: "CLEAN", status_changed_at: t, created_at: t, updated_at: t };
  const keys = Object.keys(row);
  getDb().prepare(`INSERT INTO clothing_items (${keys.join(",")}) VALUES (${keys.map((k) => `@${k}`).join(",")})`).run(row);
  getDb()
    .prepare(`INSERT INTO status_logs (id, item_id, from_status, to_status, source, note, created_at) VALUES (?, ?, NULL, 'CLEAN', 'manual', ?, ?)`)
    .run(newId(), id, status === "CLEAN" ? "Ditambahkan, dikonfirmasi bersih" : "Ditambahkan", t);
  if (status === "LAUNDRY") addToBasket([id], "Pakaian baru");
  return id;
}

export function updateItem(id: string, input: z.output<typeof itemSchema>) {
  const item = getItem(id);
  const row = { ...input, max_wears: isSingleUse(input.category) ? null : input.max_wears, updated_at: nowIso(), id };
  const keys = Object.keys(row).filter((k) => k !== "id");
  getDb().prepare(`UPDATE clothing_items SET ${keys.map((k) => `${k} = @${k}`).join(", ")} WHERE id = @id`).run(row);
  if (item.laundry_group !== input.laundry_group) {
    getDb().prepare(`UPDATE laundry_items SET laundry_group = ?, updated_at = ? WHERE item_id = ? AND closed_at IS NULL`).run(input.laundry_group, nowIso(), id);
  }
}

function assertNotInLaundry(item: Item, verb: string) {
  const active = getDb().prepare(`SELECT batch_id FROM laundry_items WHERE item_id = ? AND closed_at IS NULL`).get(item.id) as { batch_id: string | null } | undefined;
  if (active?.batch_id) throw new AppError(`"${item.name}" sedang dalam proses cuci. Selesaikan atau batalkan prosesnya sebelum ${verb}.`);
  if (active) throw new AppError(`"${item.name}" masih di keranjang cucian. Keluarkan dulu sebelum ${verb}.`);
}
export function deleteItem(id: string) {
  const item = getItem(id);
  assertNotInLaundry(item, "menghapus");
  getDb().prepare(`DELETE FROM clothing_items WHERE id = ?`).run(id);
  getDb().prepare(`DELETE FROM outfit_plans WHERE NOT EXISTS (SELECT 1 FROM outfit_plan_items p WHERE p.plan_id = outfit_plans.id)`).run();
}
export function setArchived(id: string, archived: boolean) {
  const item = getItem(id);
  if (archived) assertNotInLaundry(item, "mengarsipkan");
  const t = nowIso();
  getDb().prepare(`UPDATE clothing_items SET archived_at = ?, updated_at = ? WHERE id = ?`).run(archived ? t : null, t, id);
}

/** Koreksi manual: tetap tercatat, dan keranjang selalu konsisten dengan status. */
export function correctStatus(raw: z.input<typeof manualStatusSchema>) {
  const { item_id, status, wear_count, note } = manualStatusSchema.parse(raw);
  const item = getItem(item_id);
  if (item.archived_at) throw new AppError("Pakaian ini diarsipkan. Aktifkan kembali terlebih dahulu.");
  const active = getDb().prepare(`SELECT id, batch_id FROM laundry_items WHERE item_id = ? AND closed_at IS NULL`).get(item_id) as { id: string; batch_id: string | null } | undefined;
  if (active?.batch_id) throw new AppError("Pakaian ini sedang dalam proses cuci. Atur tahapnya di halaman Laundry.");
  if (status === "CLEAN" && wear_count > 0) throw new AppError("Status Bersih berarti hitungan pemakaian 0. Pilih Tersimpan jika sudah pernah dipakai.");
  const reason = note ? `Koreksi manual: ${note}` : "Koreksi manual";
  if (status === "LAUNDRY") {
    if (!active) insertBasketRow(item, "Lainnya");
  } else if (active) {
    getDb().prepare(`DELETE FROM laundry_items WHERE id = ?`).run(active.id);
  }
  setStatus(item, status, reason, "manual", wear_count);
}

export function statusHistory(itemId: string) {
  return getDb().prepare(`SELECT * FROM status_logs WHERE item_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50`).all(itemId) as {
    id: string; from_status: Status | null; to_status: Status; source: "auto" | "manual"; note: string | null; created_at: string;
  }[];
}
export const wearHistory = (itemId: string) =>
  getDb().prepare(`SELECT id, worn_on, session, wear_number, limit_at_time FROM wear_logs WHERE item_id = ? ORDER BY worn_on DESC, session DESC LIMIT 100`).all(itemId) as {
    id: string; worn_on: string; session: number; wear_number: number; limit_at_time: number;
  }[];
export const washHistory = (itemId: string) =>
  getDb().prepare(`SELECT id, washed_at, completed_at, wears_before_wash, duration_minutes, notes FROM laundry_history WHERE item_id = ? ORDER BY completed_at DESC LIMIT 100`).all(itemId) as {
    id: string; washed_at: string; completed_at: string; wears_before_wash: number; duration_minutes: number | null; notes: string | null;
  }[];

function insertBasketRow(item: Item, reason: string) {
  const t = nowIso();
  getDb()
    .prepare(`INSERT INTO laundry_items (id, batch_id, item_id, item_name, category, laundry_group, reason, prev_status, added_at, created_at, updated_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(newId(), item.id, item.name, item.category, item.laundry_group, reason, item.status, t, t, t);
}
/** Yang sudah ada di keranjang dilewati, jadi klik ganda aman. */
export function addToBasket(itemIds: string[], reason: string): number {
  let added = 0;
  for (const id of itemIds) {
    const item = getItem(id);
    if (item.status === "LAUNDRY") continue;
    if (item.archived_at) throw new AppError(`"${item.name}" diarsipkan.`);
    if (IN_WASH_STATUSES.includes(item.status)) throw new AppError(`"${item.name}" sedang ${STATUS_META[item.status].label.toLowerCase()}.`);
    insertBasketRow(item, reason);
    setStatus(item, "LAUNDRY", reason);
    added++;
  }
  return added;
}
