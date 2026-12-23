import type { Metadata } from "next";
import { listItems } from "@/server/services/items";
import { activeBatches, basket, schedule, washRecords } from "@/server/services/laundry";
import { getSettings } from "@/server/services/settings";
import { LaundryView } from "./view";

export const metadata: Metadata = { title: "Laundry" };

export default async function LaundryPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams;
  const s = getSettings();
  return <LaundryView key={open} open={open === "add" || open === "start" ? open : null} items={listItems()} basket={basket()} batches={activeBatches()} history={washRecords()} schedule={schedule()} tz={s.timezone} laundryDays={s.laundry_days} laundryTime={s.laundry_time} capacity={s.thresholds.basket_capacity} />;
}
