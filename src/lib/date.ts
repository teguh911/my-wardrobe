/**
 * Dua bentuk waktu dipakai di seluruh aplikasi:
 *  - "YYYY-MM-DD": tanggal kalender di zona waktu pengguna.
 *  - ISO UTC: titik waktu persis (created_at, washing_at, ...).
 */
const partsCache = new Map<string, Intl.DateTimeFormat>();
function parts(date: Date, tz: string) {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    partsCache.set(tz, f);
  }
  return Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
}

export function dateIn(tz: string, at: Date | string = new Date()): string {
  const p = parts(new Date(at), tz);
  return `${p.year}-${p.month}-${p.day}`;
}
export function timeIn(tz: string, at: Date | string = new Date()): string {
  const p = parts(new Date(at), tz);
  return `${p.hour}:${p.minute}`;
}
/** Jam dinding di `tz` menjadi titik waktu UTC. */
export function zonedToDate(day: string, time: string, tz: string): Date {
  const guess = new Date(`${day}T${time}:00Z`);
  const p = parts(guess, tz);
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}

const noon = (day: string) => new Date(`${day}T12:00:00Z`);
export function addDays(day: string, n: number): string {
  const d = noon(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diffDays = (a: string, b: string) => Math.round((noon(a).getTime() - noon(b).getTime()) / 86400000);
/** 0 = Minggu ... 6 = Sabtu */
export const weekday = (day: string) => noon(day).getUTCDay();
/** Senin pada minggu yang memuat `day`. */
export const startOfWeek = (day: string) => addDays(day, -((weekday(day) + 6) % 7));
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const hoursSince = (iso: string, now: Date) => (now.getTime() - new Date(iso).getTime()) / 3600000;

export function isValidDay(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(noon(s).getTime()) && noon(s).toISOString().slice(0, 10) === s;
}

export const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", ...o });
const LONG = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const MEDIUM = fmt({ day: "numeric", month: "short", year: "numeric" });
const SHORT = fmt({ weekday: "short", day: "numeric", month: "short" });
const MONTH = fmt({ month: "long", year: "numeric" });
export const formatDay = (day: string, style: "long" | "medium" | "short" = "medium") =>
  (style === "long" ? LONG : style === "short" ? SHORT : MEDIUM).format(noon(day));
export const formatMonth = (month: string) => MONTH.format(noon(`${month}-01`));
export const formatDateTime = (iso: string, tz: string) => `${formatDay(dateIn(tz, iso))}, ${timeIn(tz, iso).replace(":", ".")}`;

export function relativeDay(day: string, today: string): string {
  const d = diffDays(day, today);
  if (d === 0) return "hari ini";
  if (d === 1) return "besok";
  if (d === -1) return "kemarin";
  return d > 0 ? `${d} hari lagi` : `${-d} hari lalu`;
}
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(0, Math.round(minutes))} menit`;
  const h = Math.floor(minutes / 60);
  if (h < 24) return `${h} jam${minutes % 60 >= 1 ? ` ${Math.round(minutes % 60)} menit` : ""}`;
  return `${Math.floor(h / 24)} hari${h % 24 ? ` ${h % 24} jam` : ""}`;
}
