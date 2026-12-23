import "server-only";
import type { z } from "zod";
import { effectiveLimit, isSingleUse, STATUS_META, WEARABLE_STATUSES, type Status } from "@/lib/constants";
import { dateIn, diffDays } from "@/lib/date";
import type { AfterWear, DailyOutfit, DailyOutfitItem } from "@/lib/types";
import { afterWearSchema, wearSchema } from "@/lib/validation";
import { getDb, newId, nowIso } from "../db";
import { AppError } from "../errors";
import { addToBasket, getItem, limitOf, setStatus } from "./items";
import { getSettings, today } from "./settings";

/** Apakah pakaian sudah dicuci setelah tanggal pemakaian yang dicatat belakangan? */
function washedSince(itemId: string, day: string, tz: string) {
  const last = getDb().prepare(`SELECT MAX(washed_at) AS at FROM laundry_history WHERE item_id = ?`).get(itemId) as { at: string | null };
  return last.at !== null && dateIn(tz, last.at) >= day;
}

export type WearResult = { recorded: number; skipped: string[]; atLimit: string[] };

/**
 * Mencatat pemakaian. Tiga lapis pencegah pencatatan ganda:
 *  1. request_id yang sama tidak pernah diproses dua kali;
 *  2. item yang sudah tercatat di tanggal itu dilewati, kecuali diminta eksplisit lewat repeat_ids;
 *  3. UNIQUE(item_id, worn_on, session) di database.
 */
export function logWear(raw: z.input<typeof wearSchema>): WearResult {
  const input = wearSchema.parse(raw);
  const db = getDb();
  const { timezone: tz } = getSettings();
  const now = today();
  if (diffDays(input.date, now) > 0) throw new AppError("Pemakaian tidak bisa dicatat untuk tanggal yang belum tiba. Gunakan Outfit Planner.");
  const result: WearResult = { recorded: 0, skipped: [], atLimit: [] };
  if (db.prepare(`SELECT 1 FROM wear_logs WHERE request_id = ?`).get(input.request_id)) return result;

  const t = nowIso();
  db.prepare(`INSERT INTO daily_outfits (id, date, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(date) DO NOTHING`).run(newId(), input.date, input.notes, t, t);
  const outfit = db.prepare(`SELECT id, notes FROM daily_outfits WHERE date = ?`).get(input.date) as { id: string; notes: string | null };
  if (input.notes && input.notes !== outfit.notes) db.prepare(`UPDATE daily_outfits SET notes = ?, updated_at = ? WHERE id = ?`).run(input.notes, t, outfit.id);

  for (const id of input.item_ids) {
    const item = getItem(id);
    const { n } = db.prepare(`SELECT COALESCE(MAX(session), 0) AS n FROM wear_logs WHERE item_id = ? AND worn_on = ?`).get(id, input.date) as { n: number };
    if (n > 0 && !input.repeat_ids.includes(id)) {
      result.skipped.push(item.name);
      continue;
    }
    if (item.archived_at) throw new AppError(`"${item.name}" diarsipkan dan tidak bisa dipakai.`);
    if (!WEARABLE_STATUSES.includes(item.status)) {
      throw new AppError(`"${item.name}" tidak tersedia (status: ${STATUS_META[item.status].label}).`);
    }
    // Mencatat hari lampau untuk pakaian yang sejak itu sudah dicuci: riwayat bertambah, hitungan sekarang tidak.
    const counted = !(input.date < now && washedSince(id, input.date, tz));
    if (counted && isSingleUse(item.category) && item.wear_count > 0) {
      throw new AppError(`"${item.name}" hanya untuk sekali pakai. Cuci dulu sebelum dipakai lagi.`);
    }
    const count = counted ? item.wear_count + 1 : 0;
    const limit = limitOf(item);
    db.prepare(
      `INSERT INTO wear_logs (id, item_id, outfit_id, item_name, category, worn_on, session, counted, wear_number, limit_at_time, prev_status, request_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(newId(), id, outfit.id, item.name, item.category, input.date, n + 1, Number(counted), count, limit, item.status, input.request_id, t, t);
    db.prepare(
      `INSERT INTO daily_outfit_items (id, outfit_id, item_id, item_name, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(outfit_id, item_id) DO UPDATE SET after_wear = NULL, updated_at = excluded.updated_at`,
    ).run(newId(), outfit.id, id, item.name, item.category, t, t);
    if (counted) {
      setStatus(item, "WORN", `Dipakai ${input.date}`, "auto", count);
      if (count >= limit) result.atLimit.push(item.name);
    }
    result.recorded++;
  }
  if (input.plan_id) db.prepare(`UPDATE outfit_plans SET used_at = ?, updated_at = ? WHERE id = ? AND used_at IS NULL AND plan_date IS NOT NULL`).run(t, t, input.plan_id);
  db.prepare(`DELETE FROM daily_outfits WHERE id = ? AND NOT EXISTS (SELECT 1 FROM daily_outfit_items WHERE outfit_id = ?)`).run(outfit.id, outfit.id);
  return result;
}

/** Menghapus satu pemakaian yang salah catat (yang terakhir di tanggal itu). */
export function removeWear(outfitItemId: string) {
  const db = getDb();
  const row = db.prepare(`SELECT o.id, o.outfit_id, o.item_id, d.date FROM daily_outfit_items o JOIN daily_outfits d ON d.id = o.outfit_id WHERE o.id = ?`).get(outfitItemId) as
    | { id: string; outfit_id: string; item_id: string | null; date: string }
    | undefined;
  if (!row) throw new AppError("Catatan pemakaian sudah tidak ada.");
  if (!row.item_id) throw new AppError("Pakaian ini sudah dihapus; riwayatnya disimpan untuk statistik.");
  const log = db.prepare(`SELECT * FROM wear_logs WHERE item_id = ? AND worn_on = ? ORDER BY session DESC LIMIT 1`).get(row.item_id, row.date) as
    | { id: string; counted: number; session: number; prev_status: Status; created_at: string }
    | undefined;
  if (log) {
    db.prepare(`DELETE FROM wear_logs WHERE id = ?`).run(log.id);
    const item = getItem(row.item_id);
    const washed = db.prepare(`SELECT 1 FROM laundry_history WHERE item_id = ? AND completed_at >= ?`).get(item.id, log.created_at);
    if (log.counted && !washed) {
      const count = Math.max(0, item.wear_count - 1);
      // Kembalikan ke status sebelum dipakai hanya bila pengguna belum mengambil keputusan lain.
      const latest = !db.prepare(`SELECT 1 FROM wear_logs WHERE item_id = ? AND created_at > ?`).get(item.id, log.created_at);
      setStatus(item, item.status === "WORN" && latest ? log.prev_status : item.status, "Catatan pemakaian dihapus", "auto", count);
    }
  }
  if (!log || log.session === 1) db.prepare(`DELETE FROM daily_outfit_items WHERE id = ?`).run(row.id);
  db.prepare(`DELETE FROM daily_outfits WHERE id = ? AND NOT EXISTS (SELECT 1 FROM daily_outfit_items WHERE outfit_id = ?)`).run(row.outfit_id, row.outfit_id);
}

/** Keputusan setelah dipakai (dari WORN) atau setelah diangin-anginkan (dari AIRING). */
export function decideAfterWear(raw: z.input<typeof afterWearSchema>) {
  const { item_ids, choice } = afterWearSchema.parse(raw);
  const db = getDb();
  for (const id of item_ids) {
    const item = getItem(id);
    if (item.status !== "WORN" && item.status !== "AIRING") throw new AppError(`"${item.name}" sudah berstatus ${STATUS_META[item.status].label}.`);
    if (choice !== "laundry" && isSingleUse(item.category)) throw new AppError(`"${item.name}" hanya untuk sekali pakai, jadi harus masuk keranjang cucian.`);
    if (choice === "airing" && item.status === "AIRING") continue;
    if (choice === "laundry") addToBasket([id], item.wear_count >= limitOf(item) ? "Mencapai batas pemakaian" : "Sudah dipakai");
    else if (choice === "airing") setStatus(item, "AIRING", "Diangin-anginkan setelah dipakai");
    else setStatus(item, "STORED", item.status === "AIRING" ? "Selesai diangin-anginkan" : "Masih layak dipakai lagi");
    db.prepare(
      `UPDATE daily_outfit_items SET after_wear = ?, updated_at = ? WHERE id = (
         SELECT o.id FROM daily_outfit_items o JOIN daily_outfits d ON d.id = o.outfit_id WHERE o.item_id = ? ORDER BY d.date DESC LIMIT 1)`,
    ).run(choice satisfies AfterWear, nowIso(), id);
  }
}

export function outfitsBetween(from: string, to: string): DailyOutfit[] {
  const db = getDb();
  const { default_limits } = getSettings();
  const outfits = db.prepare(`SELECT id, date, notes FROM daily_outfits WHERE date BETWEEN ? AND ? ORDER BY date DESC`).all(from, to) as Omit<DailyOutfit, "items">[];
  const rows = db
    .prepare(
      `SELECT o.id, o.outfit_id, o.item_id, o.item_name, o.category, o.after_wear, i.color, i.photo_id, i.status, i.wear_count, i.max_wears, i.subcategory,
         (SELECT COUNT(*) FROM wear_logs w WHERE w.item_id = o.item_id AND w.worn_on = d.date) AS times
       FROM daily_outfit_items o JOIN daily_outfits d ON d.id = o.outfit_id LEFT JOIN clothing_items i ON i.id = o.item_id
       WHERE d.date BETWEEN ? AND ? ORDER BY o.created_at, o.rowid`,
    )
    .all(from, to) as (DailyOutfitItem & { outfit_id: string; max_wears: number | null; subcategory: string | null })[];
  const byOutfit = new Map<string, typeof rows>();
  for (const r of rows) byOutfit.set(r.outfit_id, [...(byOutfit.get(r.outfit_id) ?? []), r]);
  return outfits.map((o) => ({
    ...o,
    items: (byOutfit.get(o.id) ?? []).map(({ outfit_id: _o, max_wears, subcategory, ...r }) => ({
      ...r,
      times: Math.max(1, r.times),
      limit: r.item_id ? effectiveLimit({ category: r.category, subcategory, max_wears }, default_limits) : null,
    })),
  }));
}
export const outfitOn = (day: string) => outfitsBetween(day, day)[0] ?? null;
