import type { Metadata } from "next";
import { addDays, isValidDay } from "@/lib/date";
import { listItems } from "@/server/services/items";
import { planOn } from "@/server/services/plans";
import { today } from "@/server/services/settings";
import { outfitOn, outfitsBetween } from "@/server/services/wear";
import { DailyWear } from "./view";

export const metadata: Metadata = { title: "Daily Wear" };

export default async function DailyWearPage({ searchParams }: { searchParams: Promise<{ date?: string; pick?: string }> }) {
  const { date, pick } = await searchParams;
  const now = today();
  const day = date && isValidDay(date) && date <= now ? date : now;
  return <DailyWear key={`${day}-${pick}`} startPicking={pick === "1"} today={now} day={day} items={listItems()} outfit={outfitOn(day)} plan={planOn(day)} recent={outfitsBetween(addDays(now, -14), now).filter((o) => o.date !== day)} />;
}
