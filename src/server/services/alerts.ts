import "server-only";
import { isSingleUse, READY_STATUSES } from "@/lib/constants";
import { addDays, dateIn, diffDays, formatDay, formatDuration, hoursSince, timeIn } from "@/lib/date";
import type { Alert, AlertKind, AlertLevel, ItemView } from "@/lib/types";
import { getDb, nowIso } from "../db";
import { listItems } from "./items";
import { activeBatches, basket, schedule } from "./laundry";
import { planOn } from "./plans";
import { getSettings } from "./settings";

const names = (items: { name: string }[]) => {
  const shown = items.slice(0, 3).map((i) => i.name).join(", ");
  return items.length > 3 ? `${shown}, dan ${items.length - 3} lainnya` : shown;
};
const newest = (values: string[]) => values.reduce((a, b) => (a > b ? a : b));

/**
 * Semua pengingat dihitung langsung dari keadaan saat ini; tidak ada yang disimpan
 * selain daftar yang sudah ditutup. Kunci memuat waktu kejadian terbaru, sehingga
 * pengingat yang ditutup hanya muncul lagi jika ada kejadian baru.
 */
export function computeAlerts(now = new Date()): Alert[] {
  const s = getSettings();
  const t = s.thresholds;
  const on = s.notifications;
  const today = dateIn(s.timezone, now);
  const evening = timeIn(s.timezone, now) >= s.reminder_time;
  const items = listItems();
  const alerts: Alert[] = [];
  const push = (kind: AlertKind, level: AlertLevel, key: string, title: string, body: string, href: string) =>
    alerts.push({ key: `${kind}:${key}`, kind, level, title, body, href });
  const older = (list: ItemView[], hours: number) => list.filter((i) => hoursSince(i.status_changed_at, now) >= hours);

  const entries = basket();
  if (on.laundry) {
    const sch = schedule(now);
    const count = items.filter((i) => i.status === "LAUNDRY").length;
    if (sch.due) {
      push("laundry", "urgent", `due:${sch.nextAt}`, "Waktunya mencuci", `Jadwal ${formatDay(sch.nextDay, "short")} sudah tiba. ${count} pakaian menunggu dicuci.`, "/laundry");
    } else if (count > 0 && evening && sch.nextDay === addDays(today, 1)) {
      push("laundry", "info", `soon:${sch.nextAt}`, "Besok jadwal mencuci", `${count} pakaian sudah ada di keranjang.`, "/laundry");
    }
  }
  if (on.basket && entries.length > 0) {
    if (entries.length >= t.basket_capacity) {
      push("basket", "warn", `full:${newest(entries.map((e) => e.added_at))}`, "Keranjang cucian penuh", `${entries.length} dari ${t.basket_capacity} pakaian. Pertimbangkan mencuci lebih awal.`, "/laundry");
    }
    const stale = entries.filter((e) => hoursSince(e.added_at, now) >= t.basket_days * 24);
    if (stale.length) {
      push("basket", "warn", `stale:${newest(stale.map((e) => e.added_at))}`, `Lebih dari ${t.basket_days} hari di keranjang`, names(stale.map((e) => ({ name: e.item_name }))), "/laundry");
    }
  }
  if (on.limit) {
    const at = items.filter((i) => ["WORN", "AIRING", "STORED"].includes(i.status) && i.wear_count >= i.limit);
    if (at.length) {
      push("limit", "warn", newest(at.map((i) => i.status_changed_at)), at.length === 1 ? `${at[0].name} perlu dicuci` : `${at.length} pakaian perlu dicuci`,
        at.length === 1 ? `Sudah dipakai ${at[0].wear_count} kali, batasnya ${at[0].limit} kali.` : `Mencapai batas pemakaian: ${names(at)}`, "/daily-wear");
    }
    const stale = items.filter((i) => {
      if (!["WORN", "AIRING", "STORED"].includes(i.status) || i.wear_count === 0 || i.wear_count >= i.limit) return false;
      return diffDays(today, dateIn(s.timezone, i.last_washed_at ?? i.created_at)) >= t.unwashed_days;
    });
    if (stale.length) push("unwashed", "info", newest(stale.map((i) => i.last_washed_at ?? i.created_at)), `Sudah dipakai, ${t.unwashed_days} hari lebih belum dicuci`, names(stale), "/closet?status=STORED");
  }
  if (on.airing) {
    const worn = older(items.filter((i) => i.status === "WORN"), t.worn_days * 24);
    if (worn.length) push("worn", "warn", newest(worn.map((i) => i.status_changed_at)), "Belum diputuskan setelah dipakai", `${names(worn)}. Pakai lagi, angin-anginkan, atau cuci?`, "/daily-wear");
    const airing = older(items.filter((i) => i.status === "AIRING"), t.airing_days * 24);
    if (airing.length) push("airing", "warn", newest(airing.map((i) => i.status_changed_at)), `Diangin-anginkan lebih dari ${t.airing_days} hari`, names(airing), "/daily-wear");
  }
  if (on.drying) {
    for (const b of activeBatches()) {
      const n = `${b.items.length} pakaian`;
      if (b.stage === "WASHING" && hoursSince(b.washing_at!, now) >= t.washing_hours) {
        push("process", "urgent", `wash:${b.id}`, "Cucian belum dijemur", `${n} mulai dicuci ${formatDuration(hoursSince(b.washing_at!, now) * 60)} lalu. Segera pindahkan agar tidak bau.`, "/laundry");
      }
      if (b.stage === "DRYING") {
        const h = hoursSince(b.drying_at!, now);
        if (h >= t.drying_long_hours) push("process", "warn", `drylong:${b.id}`, "Terlalu lama dijemur", `${n} sudah dijemur ${formatDuration(h * 60)}. Angkat, lalu setrika atau simpan.`, "/laundry");
        else if (h >= t.drying_hours) push("process", "info", `dry:${b.id}`, "Jemuran kemungkinan sudah kering", `${n} sudah dijemur ${formatDuration(h * 60)}. Lanjut setrika atau simpan.`, "/laundry");
      }
      if (b.stage === "IRONING" && hoursSince(b.ironing_at!, now) >= t.ironing_hours) {
        push("process", "warn", `iron:${b.id}`, "Setrikaan belum selesai", `${n} masih di tahap setrika. Simpan bila sudah selesai.`, "/laundry");
      }
    }
  }
  if (on.plan && items.length > 0) {
    const tomorrow = addDays(today, 1);
    const plan = planOn(tomorrow);
    if (!plan && evening) push("plan", "info", `missing:${tomorrow}`, "Outfit besok belum direncanakan", formatDay(tomorrow, "long"), "/planner");
    for (const [day, p] of [[today, planOn(today)], [tomorrow, plan]] as const) {
      const missing = p && !p.used_at ? p.items.filter((i) => i.status === null || i.archived || ["LAUNDRY", "WASHING", "DRYING", "IRONING"].includes(i.status)) : [];
      if (missing.length) push("plan", "warn", `blocked:${p!.id}:${missing.length}`, `Rencana outfit ${day === today ? "hari ini" : "besok"} perlu diganti`, `Tidak tersedia: ${names(missing.map((i) => ({ name: i.item_name })))}`, "/planner");
    }
  }
  if (on.repair) {
    const broken = items.filter((i) => i.open_repairs > 0 || i.condition === "perlu_diperbaiki");
    if (broken.length) push("repair", "info", newest(broken.map((i) => i.updated_at)), `${broken.length} pakaian perlu diperbaiki`, names(broken), "/closet?repair=1");
  }
  if (on.unused) {
    const since = (i: ItemView) => i.last_worn ?? dateIn(s.timezone, i.created_at);
    const idle = items.filter((i) => READY_STATUSES.includes(i.status) && !isSingleUse(i.category) && diffDays(today, since(i)) >= t.unused_days);
    if (idle.length) push("unused", "info", newest(idle.map(since)), `${idle.length} pakaian lama tidak dipakai`, `Lebih dari ${t.unused_days} hari: ${names(idle)}`, "/statistics#lama-tidak-dipakai");
  }
  if (on.backup && items.length > 0) {
    const last = s.last_backup_at ?? s.created_at;
    if (hoursSince(last, now) >= t.backup_days * 24) push("backup", "info", last, "Saatnya membuat backup", s.last_backup_at ? `Backup terakhir ${formatDay(dateIn(s.timezone, last))}.` : "Belum pernah ada backup.", "/settings#backup");
  }
  const rank: Record<AlertLevel, number> = { urgent: 0, warn: 1, info: 2 };
  return alerts.sort((a, b) => rank[a.level] - rank[b.level]);
}

export function visibleAlerts(now = new Date()): Alert[] {
  const dismissed = new Set((getDb().prepare(`SELECT key FROM dismissed_alerts`).all() as { key: string }[]).map((r) => r.key));
  return computeAlerts(now).filter((a) => !dismissed.has(a.key));
}
export function dismissAlerts(keys: string[]) {
  const db = getDb();
  const add = db.prepare(`INSERT OR IGNORE INTO dismissed_alerts (key, dismissed_at) VALUES (?, ?)`);
  for (const k of keys) add.run(k, nowIso());
  db.prepare(`DELETE FROM dismissed_alerts WHERE dismissed_at < ?`).run(new Date(Date.now() - 365 * 86400000).toISOString());
}
