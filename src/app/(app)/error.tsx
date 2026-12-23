"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/layout";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <EmptyState icon={CircleAlert} title="Halaman ini gagal dimuat" action={<Button onClick={reset}>Coba lagi</Button>}>Data Anda aman. Jika terus terjadi, periksa log server.</EmptyState>;
}
