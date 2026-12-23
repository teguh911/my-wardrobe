import { Skeleton } from "@/components/ui/layout";

export default function Loading() {
  return (
    <div role="status" aria-label="Memuat">
      <Skeleton className="mb-6 h-9 w-56" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-40" />)}</div>
    </div>
  );
}
