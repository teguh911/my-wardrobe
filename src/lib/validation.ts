import { z } from "zod";
import { BASKET_REASONS, CATEGORIES, CATEGORY_IDS, COLORS, CONDITIONS, LAUNDRY_GROUPS, LOCATIONS, MANUAL_STATUSES, PRIORITIES, REPAIR_TYPES, TIMEZONES } from "./constants";
import { isValidDay } from "./date";

const oneOf = (ids: readonly string[], message: string) => z.string().refine((v) => ids.includes(v), message);
const ids = (l: readonly { id: string }[]) => l.map((x) => x.id);
const optionalText = (max: number) =>
  z.string().trim().max(max, `Maksimal ${max} karakter`).nullish().transform((v) => v || null);
const optionalInt = (min: number, max: number, message: string) =>
  z.number({ message }).int(message).min(min, message).max(max, message).nullable();

export const daySchema = z.string().refine(isValidDay, "Tanggal tidak valid");
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam tidak valid");
export const idSchema = z.string().min(1).max(64);
export const idList = z.array(idSchema).min(1, "Pilih minimal satu pakaian").max(200).transform((a) => [...new Set(a)]);
const optionalDay = z.string().nullish().transform((v) => v || null).refine((v) => v === null || isValidDay(v), "Tanggal tidak valid");
const nameSchema = (what: string) => z.string().trim().min(1, `${what} wajib diisi`).max(100, "Maksimal 100 karakter");
const price = optionalInt(0, 10_000_000_000, "Harga harus berupa angka bulat, minimal 0");

export const itemSchema = z
  .object({
    name: nameSchema("Nama pakaian"),
    photo_id: idSchema.nullable(),
    category: oneOf(CATEGORY_IDS, "Pilih kategori"),
    subcategory: optionalText(60),
    color: oneOf(ids(COLORS), "Pilih warna"),
    brand: optionalText(60),
    size: optionalText(20),
    purchase_date: optionalDay,
    purchase_price: price,
    condition: oneOf(ids(CONDITIONS), "Pilih kondisi"),
    location: oneOf(ids(LOCATIONS), "Pilih lokasi"),
    max_wears: optionalInt(1, 100, "Batas pemakaian antara 1 dan 100"),
    expected_wears: optionalInt(1, 10_000, "Perkiraan umur antara 1 dan 10.000 kali"),
    laundry_group: oneOf(ids(LAUNDRY_GROUPS), "Pilih kelompok cucian"),
    notes: optionalText(1000),
  })
  .refine((v) => !v.subcategory || CATEGORIES.find((c) => c.id === v.category)?.subcategories.some((s) => s.label === v.subcategory), {
    path: ["subcategory"],
    message: "Subkategori tidak sesuai dengan kategori",
  });
export type ItemInput = z.input<typeof itemSchema>;
export const initialStatusSchema = z.enum(["CLEAN", "LAUNDRY"], { message: "Pilih kondisi kebersihan pakaian ini" });

export const manualStatusSchema = z.object({
  item_id: idSchema,
  status: z.enum(MANUAL_STATUSES),
  wear_count: z.number().int().min(0, "Minimal 0").max(1000, "Terlalu besar"),
  note: optionalText(200),
});

export const wearSchema = z.object({
  date: daySchema,
  item_ids: idList,
  /** Item yang memang dipakai lagi pada tanggal yang sama. */
  repeat_ids: z.array(idSchema).default([]),
  notes: optionalText(300),
  request_id: z.string().min(8).max(64),
  plan_id: idSchema.nullish(),
});
export const afterWearSchema = z.object({ item_ids: idList, choice: z.enum(["reuse", "airing", "laundry"]) });
export const basketSchema = z.object({ item_ids: idList, reason: oneOf(BASKET_REASONS, "Pilih alasan") });
export const batchSchema = z.object({ entry_ids: idList, notes: optionalText(300) });
export const advanceSchema = z.object({
  batch_id: idSchema,
  from: z.enum(["READY_TO_WASH", "WASHING", "DRYING", "IRONING"]),
  to: z.enum(["WASHING", "DRYING", "IRONING", "DONE"]),
  notes: optionalText(300),
});

export const planSchema = z.object({
  id: idSchema.nullish(),
  date: optionalDay,
  name: optionalText(80),
  notes: optionalText(300),
  is_favorite: z.boolean(),
  item_ids: idList,
});

export const wishlistSchema = z.object({
  name: nameSchema("Nama pakaian"),
  photo_id: idSchema.nullable(),
  category: oneOf(CATEGORY_IDS, "Pilih kategori"),
  color: oneOf(ids(COLORS), "Pilih warna"),
  estimated_price: price,
  product_url: optionalText(1000).refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), "Link harus diawali http:// atau https://"),
  priority: oneOf(ids(PRIORITIES), "Pilih prioritas"),
  notes: optionalText(1000),
});
export type WishlistInput = z.input<typeof wishlistSchema>;

export const repairSchema = z.object({ item_id: idSchema, type: oneOf(ids(REPAIR_TYPES), "Pilih jenis perbaikan"), description: optionalText(300) });

const limit = z.number().int().min(1, "Minimal 1").max(100, "Maksimal 100");
const num = (min: number, max: number) => z.number({ message: "Isi dengan angka" }).int("Harus bilangan bulat").min(min, `Minimal ${min}`).max(max, `Maksimal ${max}`);
export const settingsSchema = z.object({
  user_name: z.string().trim().max(60, "Maksimal 60 karakter"),
  photo_id: idSchema.nullable(),
  theme: z.enum(["light", "dark"]),
  timezone: oneOf(ids(TIMEZONES), "Zona waktu tidak didukung"),
  laundry_days: z.array(z.number().int().min(0).max(6)).min(1, "Pilih minimal satu hari mencuci").max(7).transform((a) => [...new Set(a)].sort()),
  laundry_time: timeSchema,
  reminder_time: timeSchema,
  default_limits: z.record(z.string(), limit),
  notifications: z.object({
    laundry: z.boolean(), basket: z.boolean(), limit: z.boolean(), airing: z.boolean(), drying: z.boolean(),
    plan: z.boolean(), repair: z.boolean(), unused: z.boolean(), backup: z.boolean(),
  }),
  thresholds: z.object({
    basket_capacity: num(1, 500), basket_days: num(1, 90), worn_days: num(1, 60), airing_days: num(1, 60),
    washing_hours: num(1, 48), drying_hours: num(1, 168), drying_long_hours: num(1, 336), ironing_hours: num(1, 336),
    unwashed_days: num(1, 365), unused_days: num(7, 1000), backup_days: num(1, 365),
  }).refine((t) => t.drying_long_hours >= t.drying_hours, { path: ["drying_long_hours"], message: "Harus sama atau lebih lama dari perkiraan kering" }),
  browser_notifications: z.boolean(),
});
export type SettingsPatch = Partial<z.input<typeof settingsSchema>>;

/** Pesan error per kolom, untuk ditampilkan di formulir. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) out[i.path.join(".")] ??= i.message;
  return out;
}
