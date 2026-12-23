import "server-only";
import type { z } from "zod";
import type { Repair, WishlistItem } from "@/lib/types";
import { repairSchema, wishlistSchema } from "@/lib/validation";
import { getDb, newId, nowIso } from "../db";
import { AppError } from "../errors";
import { getItem } from "./items";

export const listWishlist = () =>
  getDb().prepare(`SELECT * FROM wishlist_items ORDER BY purchased_at IS NOT NULL, CASE priority WHEN 'tinggi' THEN 0 WHEN 'sedang' THEN 1 ELSE 2 END, created_at DESC`).all() as WishlistItem[];

export function saveWishlist(id: string | null, raw: z.input<typeof wishlistSchema>) {
  const row = { ...wishlistSchema.parse(raw), id: id ?? newId(), t: nowIso() };
  const db = getDb();
  if (id) {
    const r = db.prepare(
      `UPDATE wishlist_items SET name=@name, photo_id=@photo_id, category=@category, color=@color, estimated_price=@estimated_price, product_url=@product_url, priority=@priority, notes=@notes, updated_at=@t WHERE id=@id`,
    ).run(row);
    if (r.changes === 0) throw new AppError("Item wishlist sudah tidak ada.");
  } else {
    db.prepare(
      `INSERT INTO wishlist_items (id, name, photo_id, category, color, estimated_price, product_url, priority, notes, created_at, updated_at)
       VALUES (@id, @name, @photo_id, @category, @color, @estimated_price, @product_url, @priority, @notes, @t, @t)`,
    ).run(row);
  }
}
export const deleteWishlist = (id: string) => void getDb().prepare(`DELETE FROM wishlist_items WHERE id = ?`).run(id);
export function markPurchased(id: string, itemId: string) {
  const r = getDb().prepare(`UPDATE wishlist_items SET purchased_at = ?, item_id = ?, updated_at = ? WHERE id = ? AND purchased_at IS NULL`).run(nowIso(), itemId, nowIso(), id);
  if (r.changes === 0) throw new AppError("Item wishlist ini sudah dipindahkan ke lemari.");
}

export const repairsOf = (itemId: string) => getDb().prepare(`SELECT * FROM clothing_repairs WHERE item_id = ? ORDER BY completed_at IS NOT NULL, created_at DESC`).all(itemId) as Repair[];
export function addRepair(raw: z.input<typeof repairSchema>) {
  const r = repairSchema.parse(raw);
  getItem(r.item_id);
  const t = nowIso();
  getDb().prepare(`INSERT INTO clothing_repairs (id, item_id, type, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`).run(newId(), r.item_id, r.type, r.description, t, t);
}
export function completeRepair(id: string) {
  getDb().prepare(`UPDATE clothing_repairs SET completed_at = ?, updated_at = ? WHERE id = ? AND completed_at IS NULL`).run(nowIso(), nowIso(), id);
}
export const deleteRepair = (id: string) => void getDb().prepare(`DELETE FROM clothing_repairs WHERE id = ?`).run(id);
