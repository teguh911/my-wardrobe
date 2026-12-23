import type { Metadata } from "next";
import { listWishlist } from "@/server/services/wishlist";
import { WishlistView } from "./view";

export const metadata: Metadata = { title: "Wishlist" };
export default function WishlistPage() {
  return <WishlistView items={listWishlist()} />;
}
