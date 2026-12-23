import { addDays, dateIn, weekday, zonedToDate } from "./date";

export type LaundrySchedule = {
  /** Jadwal berikutnya, atau jadwal yang sudah tiba dan belum dikerjakan. */
  nextAt: string;
  nextDay: string;
  due: boolean;
};

/**
 * Jadwal mencuci = hari-hari terpilih pada satu jam tertentu.
 * Jadwal terakhir dianggap "tiba" sampai ada pencucian yang dimulai untuknya.
 * Mencuci lebih awal (maks. 3 hari, atau setengah jarak antar jadwal) juga dihitung.
 */
export function laundrySchedule(input: {
  days: number[];
  time: string;
  tz: string;
  now: Date;
  /** Kapan jadwal terakhir diubah; jadwal sebelum itu tidak ditagih. */
  since: string;
  lastWashStartedAt: string | null;
  hasLaundry: boolean;
}): LaundrySchedule {
  const { days, time, tz, now } = input;
  const today = dateIn(tz, now);
  const occurrences: Date[] = [];
  for (let i = -15; i <= 8; i++) {
    const day = addDays(today, i);
    if (days.includes(weekday(day))) occurrences.push(zonedToDate(day, time, tz));
  }
  const past = occurrences.filter((d) => d <= now);
  const last = past[past.length - 1];
  const prev = past[past.length - 2];
  const next = occurrences.find((d) => d > now)!;
  const early = Math.min(3 * 86400000, (last.getTime() - prev.getTime()) / 2);
  const washed = input.lastWashStartedAt !== null && new Date(input.lastWashStartedAt).getTime() >= last.getTime() - early;
  const due = input.hasLaundry && !washed && last >= new Date(input.since);
  const at = due ? last : next;
  return { nextAt: at.toISOString(), nextDay: dateIn(tz, at), due };
}
