import type { Stage, Status } from "./constants";

export type Item = {
  id: string;
  name: string;
  photo_id: string | null;
  category: string;
  subcategory: string | null;
  color: string;
  brand: string | null;
  size: string | null;
  purchase_date: string | null;
  purchase_price: number | null;
  condition: string;
  location: string;
  /** null = ikuti batas default kategori */
  max_wears: number | null;
  /** Perkiraan total umur pakai menurut pengguna, untuk estimasi umur. */
  expected_wears: number | null;
  laundry_group: string;
  notes: string | null;
  status: Status;
  status_changed_at: string;
  wear_count: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};
/** Item plus nilai turunan yang dihitung dari riwayat. */
export type ItemView = Item & {
  limit: number;
  total_wears: number;
  last_worn: string | null;
  last_washed_at: string | null;
  open_repairs: number;
};

export type ItemRef = { item_id: string | null; item_name: string; category: string; color: string | null; photo_id: string | null };

export type AfterWear = "reuse" | "airing" | "laundry";
export type DailyOutfitItem = ItemRef & {
  id: string;
  after_wear: AfterWear | null;
  status: Status | null;
  wear_count: number | null;
  limit: number | null;
  times: number;
};
export type DailyOutfit = { id: string; date: string; notes: string | null; items: DailyOutfitItem[] };

export type PlanItem = ItemRef & { status: Status | null; archived: boolean; available: boolean };
export type Plan = { id: string; date: string | null; name: string | null; notes: string | null; is_favorite: boolean; used_at: string | null; items: PlanItem[] };

export type BasketEntry = {
  id: string;
  item_id: string;
  item_name: string;
  category: string;
  color: string;
  photo_id: string | null;
  laundry_group: string;
  reason: string;
  added_at: string;
};
export type Batch = {
  id: string;
  stage: Stage;
  notes: string | null;
  created_at: string;
  washing_at: string | null;
  drying_at: string | null;
  ironing_at: string | null;
  done_at: string | null;
  items: BasketEntry[];
};
export type WashRecord = {
  batch_id: string;
  washed_at: string;
  completed_at: string;
  duration_minutes: number | null;
  notes: string | null;
  items: (ItemRef & { wears_before_wash: number; laundry_group: string })[];
};

export type WishlistItem = {
  id: string;
  name: string;
  photo_id: string | null;
  category: string;
  color: string;
  estimated_price: number | null;
  product_url: string | null;
  priority: string;
  notes: string | null;
  purchased_at: string | null;
  item_id: string | null;
  created_at: string;
  updated_at: string;
};
export type Repair = {
  id: string;
  item_id: string;
  type: string;
  description: string | null;
  completed_at: string | null;
  created_at: string;
};

export type NotificationPrefs = {
  laundry: boolean;
  basket: boolean;
  limit: boolean;
  airing: boolean;
  drying: boolean;
  plan: boolean;
  repair: boolean;
  unused: boolean;
  backup: boolean;
};
export type Thresholds = {
  basket_capacity: number;
  basket_days: number;
  worn_days: number;
  airing_days: number;
  washing_hours: number;
  drying_hours: number;
  drying_long_hours: number;
  ironing_hours: number;
  unwashed_days: number;
  unused_days: number;
  backup_days: number;
};
export type Settings = {
  user_name: string;
  photo_id: string | null;
  theme: "light" | "dark";
  timezone: string;
  laundry_days: number[];
  laundry_time: string;
  reminder_time: string;
  currency: "IDR";
  default_limits: Record<string, number>;
  notifications: NotificationPrefs;
  thresholds: Thresholds;
  browser_notifications: boolean;
  schedule_changed_at: string;
  last_backup_at: string | null;
  created_at: string;
};

export type AlertLevel = "info" | "warn" | "urgent";
export type AlertKind = "laundry" | "basket" | "limit" | "worn" | "airing" | "process" | "plan" | "repair" | "unused" | "unwashed" | "backup";
export type Alert = { key: string; kind: AlertKind; level: AlertLevel; title: string; body: string; href: string };

export type ActionResult<T = unknown> = { ok: true; message: string; data?: T; undoId: number | null } | { ok: false; error: string };
