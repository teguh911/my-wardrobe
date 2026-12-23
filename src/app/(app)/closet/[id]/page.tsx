import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getItemView, statusHistory, washHistory, wearHistory } from "@/server/services/items";
import { getSettings, today } from "@/server/services/settings";
import { repairsOf } from "@/server/services/wishlist";
import { ItemDetail } from "./view";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: getItemView((await params).id)?.name ?? "Pakaian" };
}
export default async function ItemPage({ params }: Props) {
  const { id } = await params;
  const item = getItemView(id);
  if (!item) notFound();
  return <ItemDetail item={item} wears={wearHistory(id)} washes={washHistory(id)} statuses={statusHistory(id)} repairs={repairsOf(id)} tz={getSettings().timezone} today={today()} />;
}
