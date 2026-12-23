import "server-only";
import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_LIMITS } from "@/lib/constants";
import type { NotificationPrefs, Thresholds } from "@/lib/types";
import { MIGRATIONS, TRACKED_TABLES } from "./schema";

export const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  laundry: true, basket: true, limit: true, airing: true, drying: true, plan: true, repair: true, unused: true, backup: true,
};
export const DEFAULT_THRESHOLDS: Thresholds = {
  basket_capacity: 20, basket_days: 8, worn_days: 1, airing_days: 2, washing_hours: 3, drying_hours: 24,
  drying_long_hours: 48, ironing_hours: 24, unwashed_days: 21, unused_days: 60, backup_days: 30,
};

const holder = globalThis as unknown as { __wardrobeDb?: Database.Database };

export const dataDir = () => path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || "data");
export const newId = () => randomUUID();
export const nowIso = () => new Date().toISOString();

export function getDb(): Database.Database {
  if (!holder.__wardrobeDb) holder.__wardrobeDb = open();
  return holder.__wardrobeDb;
}
export function closeDb() {
  holder.__wardrobeDb?.close();
  holder.__wardrobeDb = undefined;
}

function open() {
  fs.mkdirSync(dataDir(), { recursive: true });
  const db = new Database(path.join(dataDir(), "wardrobe.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.transaction(() => {
    const version = db.pragma("user_version", { simple: true }) as number;
    MIGRATIONS.slice(version).forEach((sql) => db.exec(sql));
    db.pragma(`user_version = ${MIGRATIONS.length}`);
    installUndoTriggers(db);
    ensureSettings(db);
  }).immediate();
  return db;
}

export function ensureSettings(db: Database.Database) {
  const t = nowIso();
  db.prepare(
    `INSERT OR IGNORE INTO user_settings (id, user_name, theme, timezone, laundry_days, laundry_time, reminder_time, currency,
       default_limits, notifications, thresholds, browser_notifications, schedule_changed_at, created_at, updated_at)
     VALUES (1, '', 'light', 'Asia/Jakarta', '[0]', '08:00', '19:00', 'IDR', ?, ?, ?, 0, ?, ?, ?)`,
  ).run(JSON.stringify(DEFAULT_LIMITS), JSON.stringify(DEFAULT_NOTIFICATIONS), JSON.stringify(DEFAULT_THRESHOLDS), t, t, t);
}

export const columnsOf = (db: Database.Database, table: string) =>
  (db.prepare(`SELECT name FROM pragma_table_info(?)`).all(table) as { name: string }[]).map((c) => c.name);

/**
 * Setiap perubahan baris menulis SQL kebalikannya ke undo_log selama sebuah
 * grup undo aktif (lihat mutate.ts). Dengan begitu fitur undo berlaku untuk
 * semua tindakan, termasuk efek ON DELETE CASCADE, tanpa kode khusus per fitur.
 */
function installUndoTriggers(db: Database.Database) {
  for (const t of TRACKED_TABLES) {
    const cols = columnsOf(db, t);
    const log = (expr: string) => `INSERT INTO undo_log (group_id, sql) SELECT group_id, ${expr} FROM undo_state;`;
    const active = `WHEN (SELECT group_id FROM undo_state) IS NOT NULL`;
    const values = cols.map((c) => `quote(OLD.${c})`).join(`||','||`);
    const sets = cols.map((c) => `'${c}='||quote(OLD.${c})`).join(`||','||`);
    db.exec(`
      DROP TRIGGER IF EXISTS undo_${t}_i; DROP TRIGGER IF EXISTS undo_${t}_u; DROP TRIGGER IF EXISTS undo_${t}_d;
      CREATE TRIGGER undo_${t}_i AFTER INSERT ON ${t} ${active} BEGIN ${log(`'DELETE FROM ${t} WHERE id='||quote(NEW.id)`)} END;
      CREATE TRIGGER undo_${t}_u AFTER UPDATE ON ${t} ${active} BEGIN ${log(`'UPDATE ${t} SET '||${sets}||' WHERE id='||quote(OLD.id)`)} END;
      CREATE TRIGGER undo_${t}_d AFTER DELETE ON ${t} ${active} BEGIN ${log(`'INSERT INTO ${t} (${cols.join(",")}) VALUES ('||${values}||')'`)} END;
    `);
  }
}
