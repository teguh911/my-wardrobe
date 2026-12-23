"use client";

import { formatDuration } from "@/lib/date";
import { useNow } from "./hooks";

/** "3 hari 4 jam lagi", diperbarui sendiri selama halaman terbuka. */
export function Countdown({ at }: { at: string }) {
  const now = useNow();
  if (!now) return <span className="invisible">menghitung</span>;
  const minutes = (new Date(at).getTime() - now.getTime()) / 60000;
  return <>{minutes > 0 ? `${formatDuration(Math.ceil(minutes))} lagi` : `terlewat ${formatDuration(-minutes)}`}</>;
}
export function Elapsed({ since }: { since: string }) {
  const now = useNow();
  return <>{now ? formatDuration(Math.max(0, (now.getTime() - new Date(since).getTime()) / 60000)) : "…"}</>;
}
