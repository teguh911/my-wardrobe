import type { Metadata } from "next";
import { listItems } from "@/server/services/items";
import { ClosetView } from "./view";

export const metadata: Metadata = { title: "My Closet" };

export default async function ClosetPage({ searchParams }: { searchParams: Promise<{ status?: string; repair?: string }> }) {
  const q = await searchParams;
  // key: tautan dari pengingat membuka halaman dengan filter baru.
  return <ClosetView key={`${q.status}-${q.repair}`} items={listItems()} archived={listItems({ archived: true })} initialStatus={q.status ?? ""} initialRepair={q.repair === "1"} />;
}
