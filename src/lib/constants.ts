/** Kosakata domain aplikasi: satu-satunya sumber untuk kategori, status, warna, dll. */

export const STATUSES = ["CLEAN", "WORN", "AIRING", "LAUNDRY", "WASHING", "DRYING", "IRONING", "STORED"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_META: Record<Status, { label: string; description: string; tone: Tone }> = {
  CLEAN: { label: "Bersih", description: "Bersih dan siap digunakan", tone: "sage" },
  STORED: { label: "Tersimpan", description: "Sudah pernah dipakai, disimpan lagi di lemari dan masih layak pakai", tone: "sageSoft" },
  WORN: { label: "Dipakai", description: "Baru digunakan, belum diputuskan langkah berikutnya", tone: "charcoal" },
  AIRING: { label: "Diangin-anginkan", description: "Sedang diangin-anginkan", tone: "sky" },
  LAUNDRY: { label: "Keranjang", description: "Di keranjang cucian", tone: "clay" },
  WASHING: { label: "Dicuci", description: "Sedang dicuci", tone: "blue" },
  DRYING: { label: "Dijemur", description: "Sedang dijemur atau dikeringkan", tone: "sand" },
  IRONING: { label: "Disetrika", description: "Sedang disetrika", tone: "sand" },
};
export type Tone = "sage" | "sageSoft" | "charcoal" | "sky" | "clay" | "blue" | "sand" | "neutral" | "danger";

/** Siap pakai: dipakai untuk rekomendasi dan rencana. */
export const READY_STATUSES: readonly Status[] = ["CLEAN", "STORED"];
/** Boleh dicatat sebagai dipakai hari ini (belum masuk alur cucian). */
export const WEARABLE_STATUSES: readonly Status[] = ["CLEAN", "STORED", "AIRING", "WORN"];
/** Terikat pada satu batch pencucian. */
export const IN_WASH_STATUSES: readonly Status[] = ["WASHING", "DRYING", "IRONING"];
/** Status yang boleh dipilih saat koreksi manual; tahap cuci diatur lewat halaman Laundry. */
export const MANUAL_STATUSES = ["CLEAN", "STORED", "WORN", "AIRING", "LAUNDRY"] as const;

export type Slot = "top" | "bottom" | "full" | "outer" | "underwear" | "socks" | "accessory" | "sleep";
export const SLOT_LABEL: Record<Slot, string> = {
  top: "Atasan",
  bottom: "Bawahan",
  full: "Setelan",
  outer: "Luaran",
  underwear: "Pakaian dalam",
  socks: "Kaus kaki",
  accessory: "Aksesori & lainnya",
  sleep: "Pakaian tidur",
};
export const SLOT_ORDER: Slot[] = ["top", "bottom", "full", "outer", "underwear", "socks", "accessory", "sleep"];

type CategoryDef = {
  id: string;
  label: string;
  slot: Slot;
  defaultLimit: number;
  /** Selalu dicuci setelah satu kali pakai; batasnya tidak bisa diubah. */
  singleUse?: boolean;
  subcategories: { label: string; slot?: Slot; limitKey?: string }[];
};

export const CATEGORIES: CategoryDef[] = [
  { id: "tshirt", label: "T-shirt", slot: "top", defaultLimit: 3, subcategories: [{ label: "Lengan pendek" }, { label: "Lengan panjang" }, { label: "Oversize" }, { label: "Tanpa lengan" }] },
  { id: "kemeja", label: "Kemeja", slot: "top", defaultLimit: 2, subcategories: [{ label: "Lengan pendek" }, { label: "Lengan panjang" }, { label: "Batik" }, { label: "Flanel" }, { label: "Koko" }] },
  { id: "polo", label: "Polo shirt", slot: "top", defaultLimit: 2, subcategories: [{ label: "Lengan pendek" }, { label: "Lengan panjang" }] },
  { id: "hoodie", label: "Hoodie", slot: "outer", defaultLimit: 4, subcategories: [{ label: "Pullover" }, { label: "Zip" }] },
  { id: "sweater", label: "Sweater", slot: "outer", defaultLimit: 4, subcategories: [{ label: "Crewneck" }, { label: "Rajut" }, { label: "Kardigan" }] },
  { id: "jaket", label: "Jaket", slot: "outer", defaultLimit: 5, subcategories: [{ label: "Denim" }, { label: "Bomber" }, { label: "Windbreaker" }, { label: "Kulit" }] },
  { id: "celana_panjang", label: "Celana panjang", slot: "bottom", defaultLimit: 3, subcategories: [{ label: "Jeans", limitKey: "jeans" }, { label: "Chino" }, { label: "Bahan" }, { label: "Kargo" }, { label: "Jogger" }, { label: "Rok", slot: "bottom" }] },
  { id: "celana_pendek", label: "Celana pendek", slot: "bottom", defaultLimit: 3, subcategories: [{ label: "Jeans", limitKey: "jeans" }, { label: "Chino" }, { label: "Santai" }] },
  { id: "pakaian_dalam", label: "Pakaian dalam", slot: "underwear", defaultLimit: 1, singleUse: true, subcategories: [{ label: "Celana dalam" }, { label: "Kaus dalam" }, { label: "Bra" }] },
  { id: "kaus_kaki", label: "Kaus kaki", slot: "socks", defaultLimit: 1, singleUse: true, subcategories: [{ label: "Pendek" }, { label: "Panjang" }, { label: "Invisible" }] },
  { id: "olahraga", label: "Pakaian olahraga", slot: "top", defaultLimit: 1, subcategories: [{ label: "Atasan", slot: "top" }, { label: "Bawahan", slot: "bottom" }, { label: "Setelan", slot: "full" }, { label: "Jaket olahraga", slot: "outer" }] },
  { id: "tidur", label: "Pakaian tidur", slot: "sleep", defaultLimit: 2, subcategories: [{ label: "Setelan" }, { label: "Atasan" }, { label: "Bawahan" }] },
  { id: "formal", label: "Pakaian formal", slot: "outer", defaultLimit: 2, subcategories: [{ label: "Jas / blazer", slot: "outer" }, { label: "Kemeja formal", slot: "top" }, { label: "Celana formal", slot: "bottom" }, { label: "Setelan / gaun", slot: "full" }] },
  { id: "lainnya", label: "Lainnya", slot: "accessory", defaultLimit: 5, subcategories: [{ label: "Topi" }, { label: "Ikat pinggang" }, { label: "Dasi" }, { label: "Syal" }, { label: "Sarung" }, { label: "Tas" }, { label: "Sepatu" }] },
];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
const categoryMap = new Map(CATEGORIES.map((c) => [c.id, c]));

export const categoryLabel = (id: string) => categoryMap.get(id)?.label ?? id;
export const isSingleUse = (id: string) => categoryMap.get(id)?.singleUse === true;
export function slotOf(item: { category: string; subcategory: string | null }): Slot {
  const cat = categoryMap.get(item.category);
  return cat?.subcategories.find((s) => s.label === item.subcategory)?.slot ?? cat?.slot ?? "accessory";
}

/** Batas default per kategori, ditambah kunci khusus "jeans". */
export const LIMIT_KEYS: { key: string; label: string; locked?: boolean }[] = [
  ...CATEGORIES.map((c) => ({ key: c.id, label: c.label, locked: c.singleUse })),
  { key: "jeans", label: "Jeans (celana panjang & pendek)" },
];
export const DEFAULT_LIMITS: Record<string, number> = {
  ...Object.fromEntries(CATEGORIES.map((c) => [c.id, c.defaultLimit])),
  jeans: 4,
};

/** Batas pakai yang berlaku: sekali pakai > batas khusus item > default kategori. */
export function effectiveLimit(
  item: { category: string; subcategory: string | null; max_wears: number | null },
  limits: Record<string, number>,
): number {
  if (isSingleUse(item.category)) return 1;
  if (item.max_wears) return item.max_wears;
  const key = categoryMap.get(item.category)?.subcategories.find((s) => s.label === item.subcategory)?.limitKey;
  return (key && limits[key]) || limits[item.category] || DEFAULT_LIMITS[item.category] || 3;
}

export const COLORS: { id: string; label: string; hex: string; neutral?: boolean }[] = [
  { id: "hitam", label: "Hitam", hex: "#26262a", neutral: true },
  { id: "putih", label: "Putih", hex: "#fafafa", neutral: true },
  { id: "abu", label: "Abu-abu", hex: "#9a9a9c", neutral: true },
  { id: "navy", label: "Navy", hex: "#27354f", neutral: true },
  { id: "denim", label: "Denim", hex: "#566f91", neutral: true },
  { id: "krem", label: "Krem", hex: "#efe6d3", neutral: true },
  { id: "beige", label: "Beige / khaki", hex: "#cdb995", neutral: true },
  { id: "cokelat", label: "Cokelat", hex: "#76533b", neutral: true },
  { id: "biru", label: "Biru", hex: "#3a6fb5" },
  { id: "biru_muda", label: "Biru muda", hex: "#a9c8e6" },
  { id: "hijau", label: "Hijau", hex: "#3d7a4e" },
  { id: "olive", label: "Olive / sage", hex: "#87906a" },
  { id: "merah", label: "Merah", hex: "#bf3b36" },
  { id: "maroon", label: "Maroon", hex: "#6f2a35" },
  { id: "pink", label: "Pink", hex: "#e6a8b8" },
  { id: "ungu", label: "Ungu", hex: "#765a9b" },
  { id: "kuning", label: "Kuning", hex: "#e6bf4b" },
  { id: "oranye", label: "Oranye", hex: "#d97b3b" },
  { id: "motif", label: "Motif / campuran", hex: "#b7b1a6" },
];
const colorMap = new Map(COLORS.map((c) => [c.id, c]));
export const colorOf = (id: string) => colorMap.get(id) ?? COLORS[COLORS.length - 1];

export const CONDITIONS = [
  { id: "sangat_baik", label: "Sangat baik" },
  { id: "baik", label: "Baik" },
  { id: "mulai_rusak", label: "Mulai rusak" },
  { id: "perlu_diperbaiki", label: "Perlu diperbaiki" },
  { id: "tidak_layak", label: "Tidak layak pakai" },
] as const;

export const LOCATIONS = [
  { id: "lemari_utama", label: "Lemari utama" },
  { id: "laci", label: "Laci" },
  { id: "rak", label: "Rak" },
  { id: "gantungan", label: "Gantungan" },
  { id: "lainnya", label: "Tempat penyimpanan lainnya" },
] as const;

export const LAUNDRY_GROUPS = [
  { id: "putih", label: "Putih" },
  { id: "berwarna", label: "Berwarna" },
  { id: "gelap", label: "Gelap" },
  { id: "khusus", label: "Bahan khusus" },
] as const;

/** Saran kelompok cucian dari warna; pengguna tetap bisa mengubahnya. */
export function suggestLaundryGroup(color: string): string {
  if (["putih", "krem"].includes(color)) return "putih";
  if (["hitam", "navy", "denim", "cokelat", "maroon"].includes(color)) return "gelap";
  return "berwarna";
}

export const REPAIR_TYPES = [
  { id: "jahit", label: "Jahit ulang" },
  { id: "kancing", label: "Ganti kancing" },
  { id: "resleting", label: "Perbaikan resleting" },
  { id: "lainnya", label: "Perbaikan lainnya" },
] as const;

export const PRIORITIES = [
  { id: "tinggi", label: "Tinggi" },
  { id: "sedang", label: "Sedang" },
  { id: "rendah", label: "Rendah" },
] as const;

export const BASKET_REASONS = ["Sudah dipakai", "Mencapai batas pemakaian", "Terkena noda", "Berbau", "Pakaian baru", "Lama tersimpan", "Lainnya"] as const;

export const STAGES = ["READY_TO_WASH", "WASHING", "DRYING", "IRONING", "DONE"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  READY_TO_WASH: "Siap dicuci",
  WASHING: "Dicuci",
  DRYING: "Dijemur",
  IRONING: "Disetrika",
  DONE: "Selesai",
};

export const TIMEZONES = [
  { id: "Asia/Jakarta", label: "WIB (Asia/Jakarta)" },
  { id: "Asia/Makassar", label: "WITA (Asia/Makassar)" },
  { id: "Asia/Jayapura", label: "WIT (Asia/Jayapura)" },
] as const;

export const labelOf = (list: readonly { id: string; label: string }[], id: string | null) =>
  list.find((x) => x.id === id)?.label ?? id ?? "–";

export const RESET_PHRASE = "HAPUS SEMUA DATA";
