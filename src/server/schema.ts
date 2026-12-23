import { STAGES, STATUSES } from "@/lib/constants";

const list = (v: readonly string[]) => v.map((s) => `'${s}'`).join(",");
const STAMPS = `created_at TEXT NOT NULL, updated_at TEXT NOT NULL`;

/**
 * Migrasi berurutan; indeks + 1 = PRAGMA user_version. Jangan mengubah migrasi
 * yang sudah dirilis: tambahkan entri baru.
 *
 * Tabel riwayat (wear_logs, daily_outfit_items, laundry_history, laundry_items)
 * menyimpan salinan nama & kategori dan memakai ON DELETE SET NULL, sehingga
 * statistik tetap benar walau pakaiannya sudah dihapus.
 */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE photos (
    id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL
  );

  CREATE TABLE clothing_items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    photo_id TEXT,
    category TEXT NOT NULL,
    subcategory TEXT,
    color TEXT NOT NULL,
    brand TEXT,
    size TEXT,
    purchase_date TEXT,
    purchase_price INTEGER CHECK (purchase_price >= 0),
    condition TEXT NOT NULL,
    location TEXT NOT NULL,
    max_wears INTEGER CHECK (max_wears >= 1),
    expected_wears INTEGER CHECK (expected_wears >= 1),
    laundry_group TEXT NOT NULL,
    notes TEXT,
    status TEXT NOT NULL CHECK (status IN (${list(STATUSES)})),
    status_changed_at TEXT NOT NULL,
    wear_count INTEGER NOT NULL DEFAULT 0 CHECK (wear_count >= 0),
    archived_at TEXT,
    ${STAMPS}
  );
  CREATE INDEX idx_items_status ON clothing_items(status);

  CREATE TABLE status_logs (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES clothing_items(id) ON DELETE CASCADE,
    from_status TEXT,
    to_status TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('auto','manual')),
    note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_status_logs_item ON status_logs(item_id, created_at);

  CREATE TABLE daily_outfits (
    id TEXT PRIMARY KEY, date TEXT NOT NULL UNIQUE, notes TEXT, ${STAMPS}
  );
  CREATE TABLE daily_outfit_items (
    id TEXT PRIMARY KEY,
    outfit_id TEXT NOT NULL REFERENCES daily_outfits(id) ON DELETE CASCADE,
    item_id TEXT REFERENCES clothing_items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL,
    after_wear TEXT CHECK (after_wear IN ('reuse','airing','laundry')),
    ${STAMPS},
    UNIQUE (outfit_id, item_id)
  );
  CREATE INDEX idx_outfit_items_item ON daily_outfit_items(item_id);

  -- session 1 = pemakaian utama hari itu; >1 = pemakaian ulang yang dicatat terpisah.
  CREATE TABLE wear_logs (
    id TEXT PRIMARY KEY,
    item_id TEXT REFERENCES clothing_items(id) ON DELETE SET NULL,
    outfit_id TEXT REFERENCES daily_outfits(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL,
    worn_on TEXT NOT NULL,
    session INTEGER NOT NULL DEFAULT 1,
    counted INTEGER NOT NULL DEFAULT 1,
    wear_number INTEGER NOT NULL,
    limit_at_time INTEGER NOT NULL,
    prev_status TEXT NOT NULL,
    request_id TEXT NOT NULL,
    ${STAMPS},
    UNIQUE (item_id, worn_on, session),
    UNIQUE (item_id, request_id)
  );
  CREATE INDEX idx_wear_date ON wear_logs(worn_on);

  CREATE TABLE laundry_batches (
    id TEXT PRIMARY KEY,
    stage TEXT NOT NULL CHECK (stage IN (${list(STAGES)})),
    notes TEXT,
    washing_at TEXT, drying_at TEXT, ironing_at TEXT, done_at TEXT,
    ${STAMPS}
  );
  -- batch_id NULL = masih di keranjang; closed_at terisi = sudah selesai dicuci.
  CREATE TABLE laundry_items (
    id TEXT PRIMARY KEY,
    batch_id TEXT REFERENCES laundry_batches(id) ON DELETE SET NULL,
    item_id TEXT REFERENCES clothing_items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL,
    laundry_group TEXT NOT NULL,
    reason TEXT NOT NULL,
    prev_status TEXT NOT NULL,
    added_at TEXT NOT NULL,
    closed_at TEXT,
    ${STAMPS}
  );
  CREATE UNIQUE INDEX idx_laundry_active ON laundry_items(item_id) WHERE closed_at IS NULL;
  CREATE INDEX idx_laundry_batch ON laundry_items(batch_id);

  CREATE TABLE laundry_history (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL REFERENCES laundry_batches(id) ON DELETE CASCADE,
    item_id TEXT REFERENCES clothing_items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL,
    laundry_group TEXT NOT NULL,
    wears_before_wash INTEGER NOT NULL,
    washed_at TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    duration_minutes INTEGER,
    notes TEXT,
    ${STAMPS}
  );
  CREATE INDEX idx_history_item ON laundry_history(item_id);

  -- plan_date NULL = outfit favorit yang disimpan sebagai templat.
  CREATE TABLE outfit_plans (
    id TEXT PRIMARY KEY, plan_date TEXT UNIQUE, name TEXT, notes TEXT,
    is_favorite INTEGER NOT NULL DEFAULT 0, used_at TEXT, ${STAMPS}
  );
  CREATE TABLE outfit_plan_items (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL REFERENCES outfit_plans(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL REFERENCES clothing_items(id) ON DELETE CASCADE,
    ${STAMPS},
    UNIQUE (plan_id, item_id)
  );

  CREATE TABLE wishlist_items (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, photo_id TEXT, category TEXT NOT NULL, color TEXT NOT NULL,
    estimated_price INTEGER CHECK (estimated_price >= 0), product_url TEXT, priority TEXT NOT NULL, notes TEXT,
    purchased_at TEXT, item_id TEXT REFERENCES clothing_items(id) ON DELETE SET NULL, ${STAMPS}
  );

  CREATE TABLE clothing_repairs (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES clothing_items(id) ON DELETE CASCADE,
    type TEXT NOT NULL, description TEXT, completed_at TEXT, ${STAMPS}
  );

  CREATE TABLE user_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    user_name TEXT NOT NULL,
    photo_id TEXT,
    theme TEXT NOT NULL,
    timezone TEXT NOT NULL,
    laundry_days TEXT NOT NULL,
    laundry_time TEXT NOT NULL,
    reminder_time TEXT NOT NULL,
    currency TEXT NOT NULL,
    default_limits TEXT NOT NULL,
    notifications TEXT NOT NULL,
    thresholds TEXT NOT NULL,
    browser_notifications INTEGER NOT NULL,
    schedule_changed_at TEXT NOT NULL,
    last_backup_at TEXT,
    ${STAMPS}
  );

  CREATE TABLE dismissed_alerts (key TEXT PRIMARY KEY, dismissed_at TEXT NOT NULL);

  CREATE TABLE undo_groups (id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE undo_log (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL REFERENCES undo_groups(id) ON DELETE CASCADE,
    sql TEXT NOT NULL
  );
  CREATE TABLE undo_state (group_id INTEGER);
  INSERT INTO undo_state VALUES (NULL);
  `,
];

/** Tabel yang perubahannya bisa di-undo (urut: induk sebelum anak, dipakai juga saat impor). */
export const TRACKED_TABLES = [
  "clothing_items", "status_logs", "daily_outfits", "daily_outfit_items", "wear_logs",
  "laundry_batches", "laundry_items", "laundry_history", "outfit_plans", "outfit_plan_items",
  "wishlist_items", "clothing_repairs",
] as const;
/** Isi berkas backup. */
export const BACKUP_TABLES = [...TRACKED_TABLES, "user_settings"] as const;
