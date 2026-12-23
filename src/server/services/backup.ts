import "server-only";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { categoryLabel, labelOf, LAUNDRY_GROUPS, RESET_PHRASE, STATUS_META, type Status } from "@/lib/constants";
import { columnsOf, dataDir, ensureSettings, getDb, newId, nowIso } from "../db";
import { AppError } from "../errors";
import { BACKUP_TABLES } from "../schema";
import { settingsSchema } from "@/lib/validation";
import { getSettings } from "./settings";

const PHOTO_MIME: Record<string, (b: Buffer) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};
const PHOTO_MAX = 5 * 1024 * 1024;

export function savePhoto(data: Buffer): string {
  if (data.length > PHOTO_MAX) throw new AppError("Foto terlalu besar (maksimal 5 MB).");
  const mime = Object.keys(PHOTO_MIME).find((m) => PHOTO_MIME[m](data));
  if (!mime) throw new AppError("Format foto tidak didukung. Gunakan JPG, PNG, atau WebP.");
  const db = getDb();
  const id = newId();
  db.prepare(`INSERT INTO photos (id, mime, data, created_at) VALUES (?, ?, ?, ?)`).run(id, mime, data, nowIso());
  // Bersihkan foto yatim. Jeda 2 hari menjaga foto tetap ada selama undo (24 jam) masih mungkin.
  db.prepare(
    `DELETE FROM photos WHERE created_at < ? AND id NOT IN (SELECT photo_id FROM clothing_items WHERE photo_id IS NOT NULL
       UNION SELECT photo_id FROM wishlist_items WHERE photo_id IS NOT NULL UNION SELECT photo_id FROM user_settings WHERE photo_id IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM undo_groups WHERE created_at >= ?)`,
  ).run(new Date(Date.now() - 2 * 86400000).toISOString(), new Date(Date.now() - 86400000).toISOString());
  return id;
}
export const readPhoto = (id: string) => getDb().prepare(`SELECT mime, data FROM photos WHERE id = ?`).get(id) as { mime: string; data: Buffer } | undefined;

export function exportJson(includePhotos: boolean): string {
  const db = getDb();
  // Lebih dulu, agar tanggal ini ikut tersimpan di dalam backup.
  db.prepare(`UPDATE user_settings SET last_backup_at = ? WHERE id = 1`).run(nowIso());
  const tables = Object.fromEntries(BACKUP_TABLES.map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all()]));
  const photos = includePhotos
    ? (db.prepare(`SELECT * FROM photos`).all() as { id: string; mime: string; data: Buffer; created_at: string }[]).map((p) => ({ ...p, data: p.data.toString("base64") }))
    : [];
  return JSON.stringify({ app: "my-wardrobe", version: 1, exported_at: nowIso(), includes_photos: includePhotos, tables, photos });
}

const row = z.record(z.string(), z.union([z.string(), z.number(), z.null()]));
const backupSchema = z.object({
  app: z.literal("my-wardrobe"),
  version: z.literal(1),
  includes_photos: z.boolean(),
  tables: z.object(Object.fromEntries(BACKUP_TABLES.map((t) => [t, z.array(row)]))),
  photos: z.array(z.object({ id: z.string(), mime: z.string(), data: z.string(), created_at: z.string() })),
});

/** Salinan database sebelum tindakan yang menimpa semua data. */
function safetyCopy(label: string) {
  const dir = path.join(dataDir(), "backups");
  fs.mkdirSync(dir, { recursive: true });
  getDb().prepare(`VACUUM INTO ?`).run(path.join(dir, `${label}-${nowIso().replace(/[:.]/g, "-")}.db`));
  const old = fs.readdirSync(dir).filter((f) => f.endsWith(".db")).sort((a, b) => fs.statSync(path.join(dir, b)).mtimeMs - fs.statSync(path.join(dir, a)).mtimeMs).slice(5);
  for (const f of old) fs.unlinkSync(path.join(dir, f));
}
function wipe() {
  const db = getDb();
  for (const t of [...BACKUP_TABLES].reverse()) db.prepare(`DELETE FROM ${t}`).run();
  db.exec(`DELETE FROM dismissed_alerts; DELETE FROM undo_groups;`);
}

/** Mengganti seluruh data. Gagal di titik mana pun berarti data lama tetap utuh. */
export function importJson(text: string) {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AppError("Berkas bukan JSON yang valid.");
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) throw new AppError("Berkas ini bukan backup My Wardrobe yang valid.");
  const { tables, photos, includes_photos } = parsed.data;
  const db = getDb();
  safetyCopy("sebelum-impor");
  try {
    db.transaction(() => {
      db.pragma("defer_foreign_keys = ON");
      wipe();
      for (const t of BACKUP_TABLES) {
        const known = columnsOf(db, t);
        for (const r of tables[t]) {
          const cols = Object.keys(r).filter((c) => known.includes(c));
          db.prepare(`INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).run(cols.map((c) => r[c]));
        }
      }
      ensureSettings(db);
      settingsSchema.parse(getSettings());
      if (includes_photos) {
        db.prepare(`DELETE FROM photos`).run();
        for (const p of photos) {
          const data = Buffer.from(p.data, "base64");
          if (!PHOTO_MIME[p.mime]?.(data)) throw new AppError("Backup memuat foto yang rusak.");
          db.prepare(`INSERT INTO photos (id, mime, data, created_at) VALUES (?, ?, ?, ?)`).run(p.id, p.mime, data, p.created_at);
        }
      }
      if ((db.pragma("foreign_key_check") as unknown[]).length) throw new AppError("Backup tidak lengkap: ada data yang saling merujuk tetapi hilang.");
    }).immediate();
  } catch (e) {
    if (e instanceof AppError) throw e;
    console.error("Impor gagal:", e);
    throw new AppError("Isi backup tidak valid. Data Anda yang sekarang tidak berubah.");
  }
  return { items: tables.clothing_items.length, wears: tables.wear_logs.length };
}

export function resetAll(phrase: string) {
  if (phrase !== RESET_PHRASE) throw new AppError(`Ketik "${RESET_PHRASE}" untuk melanjutkan.`);
  safetyCopy("sebelum-reset");
  const db = getDb();
  db.transaction(() => {
    wipe();
    db.prepare(`DELETE FROM photos`).run();
    ensureSettings(db);
  }).immediate();
}

/** Awalan ' mencegah spreadsheet menjalankan teks sebagai rumus. */
const cell = (v: string | number | null) => {
  if (v === null) return "";
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const csv = (header: string[], rows: (string | number | null)[][]) => "\uFEFF" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

export type CsvKind = "wear" | "laundry" | "closet";
export function exportCsv(kind: CsvKind): string {
  const db = getDb();
  if (kind === "wear") {
    const rows = db.prepare(`SELECT * FROM wear_logs ORDER BY worn_on, created_at`).all() as { worn_on: string; item_name: string; category: string; session: number; wear_number: number; limit_at_time: number }[];
    return csv(["Tanggal", "Pakaian", "Kategori", "Pemakaian ke- (hari itu)", "Pemakaian ke- (sejak dicuci)", "Batas saat itu"],
      rows.map((r) => [r.worn_on, r.item_name, categoryLabel(r.category), r.session, r.wear_number, r.limit_at_time]));
  }
  if (kind === "laundry") {
    const rows = db.prepare(`SELECT * FROM laundry_history ORDER BY completed_at`).all() as { washed_at: string; completed_at: string; item_name: string; category: string; laundry_group: string; wears_before_wash: number; duration_minutes: number | null; notes: string | null }[];
    return csv(["Mulai dicuci (UTC)", "Selesai (UTC)", "Pakaian", "Kategori", "Kelompok", "Dipakai sebelum dicuci", "Durasi (menit)", "Catatan"],
      rows.map((r) => [r.washed_at, r.completed_at, r.item_name, categoryLabel(r.category), labelOf(LAUNDRY_GROUPS, r.laundry_group), r.wears_before_wash, r.duration_minutes, r.notes]));
  }
  const rows = db.prepare(`SELECT i.*, (SELECT COUNT(*) FROM wear_logs w WHERE w.item_id = i.id) AS total FROM clothing_items i ORDER BY name`).all() as { name: string; category: string; subcategory: string | null; color: string; brand: string | null; size: string | null; purchase_date: string | null; purchase_price: number | null; status: Status; wear_count: number; total: number; archived_at: string | null }[];
  return csv(["Nama", "Kategori", "Subkategori", "Warna", "Merek", "Ukuran", "Tanggal beli", "Harga (Rp)", "Status", "Dipakai sejak dicuci", "Total dipakai", "Diarsipkan"],
    rows.map((r) => [r.name, categoryLabel(r.category), r.subcategory, r.color, r.brand, r.size, r.purchase_date, r.purchase_price, STATUS_META[r.status].label, r.wear_count, r.total, r.archived_at ? "Ya" : "Tidak"]));
}
