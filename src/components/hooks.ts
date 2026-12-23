"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { undoLast } from "@/app/actions";
import type { ActionResult } from "@/lib/types";

const NETWORK = "Server tidak dapat dihubungi. Periksa koneksi lalu coba lagi.";

export async function runUndo(id?: number) {
  try {
    const r = await undoLast(id);
    if (r.ok) toast.success(r.message);
    else toast.error(r.error);
  } catch {
    toast.error(NETWORK);
  }
}

/**
 * Menjalankan server action: satu per satu (klik kedua diabaikan selama yang
 * pertama berjalan), lalu menampilkan notifikasi beserta tombol Urungkan.
 */
export function useAction() {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const run = useCallback(async <T,>(action: () => Promise<ActionResult<T>>, opts: { onSuccess?: (data: T | undefined) => void; quiet?: boolean } = {}) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const r = await action();
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      const { undoId } = r;
      if (!opts.quiet) toast.success(r.message, undoId ? { action: { label: "Urungkan", onClick: () => void runUndo(undoId) } } : undefined);
      opts.onSuccess?.(r.data);
    } catch {
      toast.error(NETWORK);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);
  return { run, pending };
}

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => { listeners.delete(cb); window.removeEventListener("storage", cb); };
};
/** Preferensi tampilan per perangkat (bukan data aplikasi). */
export function useLocalPref<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const value = useSyncExternalStore(subscribe, () => (localStorage.getItem(key) as T | null) ?? fallback, () => fallback);
  return [value, (v) => { localStorage.setItem(key, v); listeners.forEach((l) => l()); }];
}

const tick = (cb: () => void) => { const t = setInterval(cb, 30000); return () => clearInterval(t); };
/** Waktu sekarang, diperbarui tiap 30 detik; null saat render di server. */
export function useNow(): Date | null {
  const minute = useSyncExternalStore(tick, () => Math.floor(Date.now() / 30000), () => 0);
  return minute ? new Date(minute * 30000) : null;
}
