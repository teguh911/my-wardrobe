import type { Metadata } from "next";
import { addDays } from "@/lib/date";
import { listItems } from "@/server/services/items";
import { favorites, plansBetween } from "@/server/services/plans";
import { today } from "@/server/services/settings";
import { outfitsBetween } from "@/server/services/wear";
import { Planner } from "./view";

export const metadata: Metadata = { title: "Outfit Planner" };

export default function PlannerPage() {
  const now = today();
  return <Planner today={now} items={listItems()} plans={plansBetween(now, addDays(now, 60))} favorites={favorites()} past={outfitsBetween(addDays(now, -90), now).slice(0, 12)} />;
}
