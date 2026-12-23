import "server-only";
import { DEFAULT_LIMITS, isSingleUse, LIMIT_KEYS } from "@/lib/constants";
import { dateIn } from "@/lib/date";
import type { Settings } from "@/lib/types";
import { settingsSchema, type SettingsPatch } from "@/lib/validation";
import { DEFAULT_NOTIFICATIONS, DEFAULT_THRESHOLDS, getDb, nowIso } from "../db";

export function getSettings(): Settings {
  const r = getDb().prepare(`SELECT * FROM user_settings WHERE id = 1`).get() as Record<string, string | number | null>;
  return {
    user_name: r.user_name as string,
    photo_id: r.photo_id as string | null,
    theme: r.theme as Settings["theme"],
    timezone: r.timezone as string,
    laundry_days: JSON.parse(r.laundry_days as string),
    laundry_time: r.laundry_time as string,
    reminder_time: r.reminder_time as string,
    currency: "IDR",
    default_limits: { ...DEFAULT_LIMITS, ...JSON.parse(r.default_limits as string) },
    notifications: { ...DEFAULT_NOTIFICATIONS, ...JSON.parse(r.notifications as string) },
    thresholds: { ...DEFAULT_THRESHOLDS, ...JSON.parse(r.thresholds as string) },
    browser_notifications: r.browser_notifications === 1,
    schedule_changed_at: r.schedule_changed_at as string,
    last_backup_at: r.last_backup_at as string | null,
    created_at: r.created_at as string,
  };
}
export const today = () => dateIn(getSettings().timezone);

export function updateSettings(patch: SettingsPatch) {
  const data = settingsSchema.partial().parse(patch);
  const current = getSettings();
  if (data.default_limits) {
    const known = LIMIT_KEYS.map((k) => k.key);
    data.default_limits = Object.fromEntries(
      Object.entries({ ...current.default_limits, ...data.default_limits })
        .filter(([k]) => known.includes(k))
        .map(([k, v]) => [k, isSingleUse(k) ? 1 : v]),
    );
  }
  const values: Record<string, string | number | null> = { updated_at: nowIso() };
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    values[k] = typeof v === "boolean" ? Number(v) : typeof v === "object" && v !== null ? JSON.stringify(v) : v;
  }
  const scheduleChanged =
    (data.laundry_days && JSON.stringify(data.laundry_days) !== JSON.stringify(current.laundry_days)) ||
    (data.laundry_time && data.laundry_time !== current.laundry_time) ||
    (data.timezone && data.timezone !== current.timezone);
  if (scheduleChanged) values.schedule_changed_at = nowIso();
  getDb().prepare(`UPDATE user_settings SET ${Object.keys(values).map((k) => `${k} = @${k}`).join(", ")} WHERE id = 1`).run(values);
}
