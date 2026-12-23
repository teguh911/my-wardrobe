import "server-only";
import { getDb, nowIso } from "./db";
import { AppError } from "./errors";

const KEEP_GROUPS = 20;
const UNDO_HOURS = 24;

/** Jalankan perubahan secara atomik dan catat sebagai satu langkah yang bisa di-undo. */
export function mutate<T>(label: string, fn: () => T): T {
  const db = getDb();
  return db
    .transaction(() => {
      const group = db.prepare(`INSERT INTO undo_groups (label, created_at) VALUES (?, ?)`).run(label, nowIso()).lastInsertRowid;
      db.prepare(`UPDATE undo_state SET group_id = ?`).run(group);
      const result = fn();
      db.prepare(`UPDATE undo_state SET group_id = NULL`).run();
      db.prepare(`DELETE FROM undo_groups WHERE id = ? AND NOT EXISTS (SELECT 1 FROM undo_log WHERE group_id = ?)`).run(group, group);
      db.prepare(`DELETE FROM undo_groups WHERE id <= ?`).run(Number(group) - KEEP_GROUPS);
      return result;
    })
    .immediate();
}

export type UndoInfo = { id: number; label: string; created_at: string };
export function lastUndo(): UndoInfo | null {
  const since = new Date(Date.now() - UNDO_HOURS * 3600000).toISOString();
  return (getDb().prepare(`SELECT * FROM undo_groups WHERE created_at >= ? ORDER BY id DESC LIMIT 1`).get(since) as UndoInfo) ?? null;
}

/** `expectedId` mencegah klik ganda membatalkan dua tindakan sekaligus. */
export function undo(expectedId: number): string {
  const db = getDb();
  return db
    .transaction(() => {
      const last = lastUndo();
      if (!last || last.id !== expectedId) throw new AppError("Tindakan ini sudah dibatalkan atau bukan lagi tindakan terakhir.");
      db.pragma("defer_foreign_keys = ON");
      const rows = db.prepare(`SELECT sql FROM undo_log WHERE group_id = ? ORDER BY seq DESC`).all(last.id) as { sql: string }[];
      for (const r of rows) db.exec(r.sql);
      db.prepare(`DELETE FROM undo_groups WHERE id = ?`).run(last.id);
      return last.label;
    })
    .immediate();
}
export const clearUndo = () => getDb().prepare(`DELETE FROM undo_groups`).run();
