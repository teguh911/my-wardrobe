import type { Metadata } from "next";
import { ItemForm } from "@/components/item-form";
import { PageHeader } from "@/components/ui/layout";
import { suggestLaundryGroup } from "@/lib/constants";
import { getSettings, today } from "@/server/services/settings";
import { listWishlist } from "@/server/services/wishlist";

export const metadata: Metadata = { title: "Tambah pakaian" };

export default async function NewItemPage({ searchParams }: { searchParams: Promise<{ wishlist?: string }> }) {
  const { wishlist } = await searchParams;
  const w = wishlist ? listWishlist().find((x) => x.id === wishlist && !x.purchased_at) : undefined;
  return (
    <>
      <PageHeader title={w ? "Pindahkan ke lemari" : "Tambah pakaian"} description={w && "Data dari wishlist sudah diisikan. Lengkapi sesuai barang yang dibeli."} />
      <ItemForm limits={getSettings().default_limits} today={today()} wishlistId={w?.id}
        initial={w && { name: w.name, photo_id: w.photo_id, category: w.category, color: w.color, purchase_price: w.estimated_price, purchase_date: today(), notes: w.notes, laundry_group: suggestLaundryGroup(w.color) }} />
    </>
  );
}
