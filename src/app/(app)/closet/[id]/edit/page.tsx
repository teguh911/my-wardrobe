import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemForm } from "@/components/item-form";
import { PageHeader } from "@/components/ui/layout";
import type { ItemInput } from "@/lib/validation";
import { getItemView } from "@/server/services/items";
import { getSettings, today } from "@/server/services/settings";

export const metadata: Metadata = { title: "Edit pakaian" };

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const item = getItemView((await params).id);
  if (!item) notFound();
  const { name, photo_id, category, subcategory, color, brand, size, purchase_date, purchase_price, condition, location, max_wears, expected_wears, laundry_group, notes } = item;
  const initial: ItemInput = { name, photo_id, category, subcategory, color, brand, size, purchase_date, purchase_price, condition, location, max_wears, expected_wears, laundry_group, notes };
  return (
    <>
      <PageHeader title="Edit pakaian" description={item.name} />
      <ItemForm id={item.id} initial={initial} limits={getSettings().default_limits} today={today()} />
    </>
  );
}
