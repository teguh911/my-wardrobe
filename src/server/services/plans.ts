import "server-only";
import type { z } from "zod";
import { READY_STATUSES, STATUS_META } from "@/lib/constants";
import type { Plan, PlanItem } from "@/lib/types";
import { planSchema } from "@/lib/validation";
import { getDb, newId, nowIso } from "../db";
import { AppError } from "../errors";
import { getItem } from "./items";
import { today } from "./settings";

function load(where: string, ...args: string[]): Plan[] {
  const db = getDb();
  const plans = db.prepare(`SELECT id, plan_date AS date, name, notes, is_favorite, used_at FROM outfit_plans ${where}`).all(...args) as Plan[];
  const items = db.prepare(
    `SELECT i.id AS item_id, i.name AS item_name, i.category, i.color, i.photo_id, i.status, i.archived_at IS NOT NULL AS archived
     FROM outfit_plan_items p JOIN clothing_items i ON i.id = p.item_id WHERE p.plan_id = ? ORDER BY p.rowid`,
  );
  return plans.map((p) => ({
    ...p,
    is_favorite: Boolean(p.is_favorite),
    items: (items.all(p.id) as PlanItem[]).map((i) => ({ ...i, archived: Boolean(i.archived), available: !i.archived && READY_STATUSES.includes(i.status!) })),
  }));
}
export const plansBetween = (from: string, to: string) => load(`WHERE plan_date BETWEEN ? AND ? ORDER BY plan_date`, from, to);
export const planOn = (day: string) => plansBetween(day, day)[0] ?? null;
export const favorites = () => load(`WHERE plan_date IS NULL ORDER BY created_at DESC`);

/** Satu rencana per tanggal: menyimpan ke tanggal yang sudah terisi menggantikan isinya. */
export function savePlan(raw: z.input<typeof planSchema>) {
  const input = planSchema.parse(raw);
  const db = getDb();
  if (!input.date && !input.is_favorite) throw new AppError("Pilih tanggal rencana.");
  if (input.date && input.date < today()) throw new AppError("Rencana hanya bisa dibuat untuk hari ini atau setelahnya.");
  const onDate = input.date ? (db.prepare(`SELECT id FROM outfit_plans WHERE plan_date = ?`).get(input.date) as { id: string } | undefined) : undefined;
  if (input.id && onDate && onDate.id !== input.id) db.prepare(`DELETE FROM outfit_plans WHERE id = ?`).run(onDate.id);
  const existing = input.id ?? onDate?.id;
  if (input.id && !db.prepare(`SELECT 1 FROM outfit_plans WHERE id = ?`).get(input.id)) throw new AppError("Rencana sudah tidak ada.");
  const kept = new Set(existing ? (db.prepare(`SELECT item_id FROM outfit_plan_items WHERE plan_id = ?`).all(existing) as { item_id: string }[]).map((r) => r.item_id) : []);
  for (const id of input.item_ids) {
    const item = getItem(id);
    // Favorit adalah templat; ketersediaan diperiksa saat dijadwalkan.
    if (kept.has(id) || !input.date) continue;
    if (item.archived_at || !READY_STATUSES.includes(item.status)) {
      throw new AppError(`"${item.name}" tidak tersedia (${item.archived_at ? "diarsipkan" : STATUS_META[item.status].label}).`);
    }
  }
  const t = nowIso();
  const id = existing ?? newId();
  if (existing) {
    db.prepare(`UPDATE outfit_plans SET plan_date = ?, name = ?, notes = ?, is_favorite = ?, used_at = NULL, updated_at = ? WHERE id = ?`).run(input.date, input.name, input.notes, Number(input.is_favorite), t, id);
    db.prepare(`DELETE FROM outfit_plan_items WHERE plan_id = ?`).run(id);
  } else {
    db.prepare(`INSERT INTO outfit_plans (id, plan_date, name, notes, is_favorite, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, input.date, input.name, input.notes, Number(input.is_favorite), t, t);
  }
  const add = db.prepare(`INSERT INTO outfit_plan_items (id, plan_id, item_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`);
  for (const itemId of input.item_ids) add.run(newId(), id, itemId, t, t);
  return id;
}
export function deletePlan(id: string) {
  getDb().prepare(`DELETE FROM outfit_plans WHERE id = ?`).run(id);
}
