"use client";

import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { cn, photoUrl } from "@/lib/format";
import { Button } from "./ui/button";

const MAX_SIDE = 1200;
/** Perkecil di perangkat agar unggahan cepat dan database tetap ringan. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) throw new Error("Foto tidak bisa dibaca. Gunakan JPG, PNG, atau WebP.");
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("Foto gagal diproses."))), "image/jpeg", 0.85));
}

export function PhotoUpload({ value, onChange, label = "Foto", round }: { value: string | null; onChange: (id: string | null) => void; label?: string; round?: boolean }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await fetch("/api/photos", { method: "POST", body: await shrink(file) });
      const json = (await r.json()) as { id?: string; error?: string };
      if (!r.ok || !json.id) throw new Error(json.error ?? "Foto gagal diunggah.");
      onChange(json.id);
    } catch (e) {
      toast.error(e instanceof TypeError ? "Foto gagal diunggah. Periksa koneksi." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">{label} <span className="font-normal text-ink-2">(opsional)</span></span>
      <div className={cn("relative aspect-square overflow-hidden border border-dashed border-line-strong bg-muted focus-within:outline-2 focus-within:outline-accent", round ? "w-24 rounded-full" : "w-full max-w-60 rounded-xl")}>
        {value && <img src={photoUrl(value)} alt="Pratinjau foto" className="size-full object-cover" />}
        <label htmlFor={id} className={cn("absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-sm text-ink-2", value && "opacity-0")}>
          {busy ? <LoaderCircle className="size-6 animate-spin" aria-label="Mengunggah" /> : <><ImagePlus className="size-6" strokeWidth={1.5} aria-hidden />{!round && "Ambil atau pilih foto"}<span className="sr-only">{value ? "Ganti foto" : label}</span></>}
        </label>
        <input id={id} type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {value && (
        <div className="mt-2 flex gap-1">
          <label htmlFor={id} className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-muted">Ganti</label>
          <Button variant="dangerGhost" size="sm" onClick={() => onChange(null)}><Trash2 /> Hapus foto</Button>
        </div>
      )}
    </div>
  );
}
export function ColorPicker({ value, onChange, colors, error }: { value: string; onChange: (id: string) => void; colors: { id: string; label: string; hex: string }[]; error?: string }) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium">Warna{value && <span className="font-normal text-ink-2">: {colors.find((c) => c.id === value)?.label}</span>}</legend>
      <div className="flex flex-wrap gap-1.5">
        {colors.map((c) => (
          <label key={c.id} title={c.label} className="relative flex size-10 items-center justify-center rounded-full has-checked:ring-2 has-checked:ring-accent has-focus-visible:outline-2 has-focus-visible:outline-accent">
            <input type="radio" name={name} value={c.id} checked={value === c.id} onChange={() => onChange(c.id)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={c.label} />
            <Swatch id={c.id} hex={c.hex} className="size-7" />
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs text-danger">{error}</p>}
    </fieldset>
  );
}
export const Swatch = ({ id, hex, className }: { id: string; hex: string; className?: string }) => (
  <span aria-hidden className={cn("inline-block shrink-0 rounded-full border border-black/15 dark:border-white/20", className)}
    style={{ background: id === "motif" ? "conic-gradient(#3a6fb5 25%, #e6bf4b 0 50%, #bf3b36 0 75%, #fafafa 0)" : hex }} />
);
