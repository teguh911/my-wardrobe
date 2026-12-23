import { SearchX } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";

export default function NotFound() {
  return <div className="mx-auto max-w-lg p-6 pt-24"><EmptyState icon={SearchX} title="Halaman tidak ditemukan" action={<LinkButton href="/closet">Buka My Closet</LinkButton>}>Mungkin sudah dihapus atau alamatnya salah.</EmptyState></div>;
}
