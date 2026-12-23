import "server-only";
import { addDays, dateIn, weekday } from "@/lib/date";
import type { DailyOutfit, Plan } from "@/lib/types";
import { getDb } from "../db";
import { plansBetween } from "./plans";
import { getSettings } from "./settings";
import { outfitsBetween } from "./wear";

export type CalendarDay = {
  date: string;
  outfit: DailyOutfit | null;
  plan: Plan | null;
  basket: { item_name: string; reason: string }[];
  washes: { batch_id: string; stage: string; items: string[] }[];
  laundryDay: boolean;
};

export function calendarDays(from: string, to: string): CalendarDay[] {
  const db = getDb();
  const { timezone: tz, laundry_days } = getSettings();
  const today = dateIn(tz);
  // Rentang UTC dilebihkan satu hari di kedua sisi, lalu disaring menurut tanggal lokal.
  const range = [`${addDays(from, -1)}T00:00:00.000Z`, `${addDays(to, 2)}T00:00:00.000Z`];
  const outfits = new Map(outfitsBetween(from, to).map((o) => [o.date, o]));
  const plans = new Map(plansBetween(from, to).map((p) => [p.date!, p]));
  const added = db.prepare(`SELECT item_name, reason, added_at FROM laundry_items WHERE added_at BETWEEN ? AND ? ORDER BY added_at`).all(...range) as { item_name: string; reason: string; added_at: string }[];
  const washes = db.prepare(
    `SELECT b.id AS batch_id, b.stage, b.washing_at, l.item_name FROM laundry_batches b JOIN laundry_items l ON l.batch_id = b.id
     WHERE b.washing_at BETWEEN ? AND ? ORDER BY b.washing_at`,
  ).all(...range) as { batch_id: string; stage: string; washing_at: string; item_name: string }[];

  const days: CalendarDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const batches = new Map<string, CalendarDay["washes"][number]>();
    for (const w of washes) {
      if (dateIn(tz, w.washing_at) !== d) continue;
      const b = batches.get(w.batch_id) ?? { batch_id: w.batch_id, stage: w.stage, items: [] };
      b.items.push(w.item_name);
      batches.set(w.batch_id, b);
    }
    days.push({
      date: d,
      outfit: outfits.get(d) ?? null,
      plan: plans.get(d) ?? null,
      basket: added.filter((a) => dateIn(tz, a.added_at) === d).map(({ item_name, reason }) => ({ item_name, reason })),
      washes: [...batches.values()],
      // Hanya jadwal ke depan: hari mencuci bisa diubah, jadi yang lampau tidak diklaim.
      laundryDay: d >= today && laundry_days.includes(weekday(d)),
    });
  }
  return days;
}
