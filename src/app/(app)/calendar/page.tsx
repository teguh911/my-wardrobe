import type { Metadata } from "next";
import { addDays, isValidDay, startOfWeek, addMonths } from "@/lib/date";
import { calendarDays } from "@/server/services/calendar";
import { today } from "@/server/services/settings";
import { CalendarView } from "./view";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const q = await searchParams;
  const now = today();
  const date = q.date && isValidDay(q.date) ? q.date : now;
  const view = q.view === "week" ? "week" : "month";
  const from = startOfWeek(view === "week" ? date : `${date.slice(0, 7)}-01`);
  const to = view === "week" ? addDays(from, 6) : addDays(startOfWeek(addDays(`${addMonths(date.slice(0, 7), 1)}-01`, -1)), 6);
  return <CalendarView days={calendarDays(from, to)} date={date} view={view} today={now} />;
}
