import "server-only";
import { categoryLabel, isSingleUse } from "@/lib/constants";
import { addMonths, dateIn, diffDays } from "@/lib/date";
import type { ItemView } from "@/lib/types";
import { getDb } from "../db";
import { listItems } from "./items";
import { getSettings } from "./settings";

export type Lifespan = {
  item: ItemView;
  perMonth: number;
  costPerWear: number | null;
  /** null = data belum cukup */
  remainingMonths: number | null;
};
const MIN_WEARS = 5;
const MIN_DAYS = 30;

/** Seluruh angka berasal dari wear_logs dan laundry_history; tidak ada nilai perkiraan yang dikarang. */
export function getStats() {
  const db = getDb();
  const tz = getSettings().timezone;
  const today = dateIn(tz);
  const month = today.slice(0, 7);
  const items = listItems();
  const one = (sql: string, ...a: string[]) => (db.prepare(sql).get(...a) as { v: number | null }).v;

  const perMonth = new Map(
    (db.prepare(`SELECT substr(worn_on, 1, 7) AS m, COUNT(*) AS n FROM wear_logs WHERE worn_on >= ? GROUP BY m`).all(`${addMonths(month, -5)}-01`) as { m: string; n: number }[]).map((r) => [r.m, r.n]),
  );
  const firstWorn = new Map((db.prepare(`SELECT item_id, MIN(worn_on) AS d FROM wear_logs WHERE item_id IS NOT NULL GROUP BY item_id`).all() as { item_id: string; d: string }[]).map((r) => [r.item_id, r.d]));

  const byWears = [...items].sort((a, b) => b.total_wears - a.total_wears || a.name.localeCompare(b.name));
  const reusable = items.filter((i) => !isSingleUse(i.category));
  const lifespans: Lifespan[] = byWears
    .filter((i) => i.total_wears >= MIN_WEARS && diffDays(today, firstWorn.get(i.id)!) >= MIN_DAYS)
    .map((item) => {
      const rate = item.total_wears / (diffDays(today, firstWorn.get(item.id)!) / 30.44);
      return {
        item,
        perMonth: rate,
        costPerWear: item.purchase_price ? item.purchase_price / item.total_wears : null,
        remainingMonths: item.expected_wears ? Math.max(0, item.expected_wears - item.total_wears) / rate : null,
      };
    });
  const idleSince = (i: ItemView) => i.last_worn ?? dateIn(tz, i.created_at);

  return {
    today,
    totalWears: one(`SELECT COUNT(*) AS v FROM wear_logs`) ?? 0,
    wearsThisMonth: perMonth.get(month) ?? 0,
    wearsLastMonth: perMonth.get(addMonths(month, -1)) ?? 0,
    washes: one(`SELECT COUNT(*) AS v FROM laundry_batches WHERE stage = 'DONE'`) ?? 0,
    itemsWashed: one(`SELECT COUNT(*) AS v FROM laundry_history`) ?? 0,
    avgWearsBeforeWash: one(`SELECT AVG(wears_before_wash) AS v FROM laundry_history WHERE wears_before_wash > 0 AND category NOT IN ('pakaian_dalam','kaus_kaki')`),
    months: Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5)).map((m) => ({ month: m, count: perMonth.get(m) ?? 0 })),
    categories: (db.prepare(`SELECT category, COUNT(*) AS count FROM wear_logs GROUP BY category ORDER BY count DESC`).all() as { category: string; count: number }[]).map((c) => ({ label: categoryLabel(c.category), count: c.count })),
    most: byWears.filter((i) => i.total_wears > 0).slice(0, 8),
    least: [...reusable].sort((a, b) => a.total_wears - b.total_wears || idleSince(a).localeCompare(idleSince(b))).slice(0, 8),
    idle: reusable
      .map((item) => ({ item, days: diffDays(today, idleSince(item)) }))
      .filter((x) => x.days >= getSettings().thresholds.unused_days)
      .sort((a, b) => b.days - a.days),
    lifespans,
  };
}
export type Stats = ReturnType<typeof getStats>;
