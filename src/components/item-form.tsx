"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createItem, editItem } from "@/app/actions";
import { CATEGORIES, COLORS, CONDITIONS, effectiveLimit, isSingleUse, LAUNDRY_GROUPS, LOCATIONS, suggestLaundryGroup } from "@/lib/constants";
import { cn } from "@/lib/format";
import { fieldErrors, itemSchema, type ItemInput } from "@/lib/validation";
import { useAction } from "./hooks";
import { ColorPicker, PhotoUpload } from "./photo-upload";
import { Button, LinkButton } from "./ui/button";
import { Field, Input, MoneyInput, Select, Textarea } from "./ui/field";
import { Card } from "./ui/layout";

const EMPTY: ItemInput = {
  name: "", photo_id: null, category: "", subcategory: null, color: "", brand: null, size: null, purchase_date: null, purchase_price: null,
  condition: "sangat_baik", location: "lemari_utama", max_wears: null, expected_wears: null, laundry_group: "", notes: null,
};
const intOrNull = (v: string) => (v === "" ? null : Number(v));

export function ItemForm({ id, initial, limits, wishlistId, today }: { id?: string; initial?: Partial<ItemInput>; limits: Record<string, number>; wishlistId?: string; today: string }) {
  const router = useRouter();
  const { run, pending } = useAction();
  const [v, setV] = useState<ItemInput>({ ...EMPTY, ...initial });
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Kelompok cucian mengikuti warna sampai pengguna memilih sendiri.
  const [groupTouched, setGroupTouched] = useState(Boolean(initial?.laundry_group));

  const set = <K extends keyof ItemInput>(key: K, value: ItemInput[K]) => {
    setV((p) => ({
      ...p,
      [key]: value,
      ...(key === "category" && { subcategory: null }),
      ...(key === "color" && !groupTouched && { laundry_group: suggestLaundryGroup(value as string) }),
    }));
    setErrors(({ [key]: _, ...rest }) => rest);
  };
  const category = CATEGORIES.find((c) => c.id === v.category);
  const defaultLimit = category && effectiveLimit({ category: v.category, subcategory: v.subcategory ?? null, max_wears: null }, limits);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = itemSchema.safeParse(v);
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    if (!id && !status) found.status = "Pilih salah satu";
    setErrors(found);
    if (Object.keys(found).length) {
      const form = e.currentTarget;
      requestAnimationFrame(() => form.querySelector('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    if (id) void run(() => editItem(id, v), { onSuccess: () => router.push(`/closet/${id}`) });
    else void run(() => createItem(v, status, wishlistId), { onSuccess: (d) => router.push(`/closet/${d!.id}`) });
  };
  const text = (key: "name" | "brand" | "size", props = {}) => function TextControl(p: object) {
    return <Input {...p} {...props} value={v[key] ?? ""} onChange={(e) => set(key, e.target.value)} />;
  };

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 lg:grid-cols-[17rem_1fr] lg:items-start">
      <Card><PhotoUpload value={v.photo_id} onChange={(p) => set("photo_id", p)} label="Foto pakaian" /></Card>
      <div className="grid gap-4">
        <Card title="Identitas">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama pakaian" error={errors.name} className="sm:col-span-2">{text("name", { maxLength: 100, placeholder: "mis. T-shirt hitam polos" })}</Field>
            <Field label="Kategori" error={errors.category}>{(p) => <Select {...p} value={v.category} onChange={(e) => set("category", e.target.value)} placeholder="Pilih kategori" options={CATEGORIES} />}</Field>
            <Field label="Subkategori" optional error={errors.subcategory}>
              {(p) => <Select {...p} disabled={!category} value={v.subcategory ?? ""} onChange={(e) => set("subcategory", e.target.value || null)} placeholder={category ? "Tidak ditentukan" : "Pilih kategori dulu"} options={(category?.subcategories ?? []).map((s) => ({ id: s.label, label: s.label }))} />}
            </Field>
            <div className="sm:col-span-2"><ColorPicker value={v.color} onChange={(c) => set("color", c)} colors={COLORS} error={errors.color} /></div>
            <Field label="Merek" optional error={errors.brand}>{text("brand", { maxLength: 60 })}</Field>
            <Field label="Ukuran" optional error={errors.size}>{text("size", { maxLength: 20, placeholder: "mis. M, 32, 42" })}</Field>
          </div>
        </Card>

        {!id && (
          <Card title="Kebersihan saat ini" description="Pakaian hanya dianggap bersih jika Anda memastikannya.">
            <div role="radiogroup" aria-label="Kebersihan saat ini" className="grid gap-2 sm:grid-cols-2">
              {[{ id: "CLEAN", label: "Sudah bersih", note: "Langsung siap dipakai" }, { id: "LAUNDRY", label: "Perlu dicuci dulu", note: "Masuk ke keranjang cucian" }].map((o) => (
                <label key={o.id} className={cn("cursor-pointer rounded-lg border p-3 has-focus-visible:outline-2 has-focus-visible:outline-accent", status === o.id ? "border-accent bg-accent-soft" : "border-line-strong")}>
                  <input type="radio" name="initial-status" className="sr-only" checked={status === o.id} onChange={() => { setStatus(o.id); setErrors(({ status: _, ...r }) => r); }} />
                  <span className="block text-sm font-medium">{o.label}</span>
                  <span className="block text-xs text-ink-2">{o.note}</span>
                </label>
              ))}
            </div>
            {errors.status && <p role="alert" className="mt-2 text-xs text-danger">{errors.status}</p>}
          </Card>
        )}

        <Card title="Perawatan & penyimpanan">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Batas pemakaian sebelum dicuci" optional={!isSingleUse(v.category)} error={errors.max_wears}
              hint={isSingleUse(v.category) ? "Kategori ini selalu dicuci setelah sekali pakai." : defaultLimit ? `Kosongkan untuk mengikuti default: ${defaultLimit} kali.` : "Kosongkan untuk mengikuti default kategori."}>
              {(p) => <Input {...p} type="number" min={1} max={100} inputMode="numeric" disabled={isSingleUse(v.category)} placeholder={defaultLimit ? String(defaultLimit) : ""} value={isSingleUse(v.category) ? 1 : (v.max_wears ?? "")} onChange={(e) => set("max_wears", intOrNull(e.target.value))} />}
            </Field>
            <Field label="Kelompok cucian" error={errors.laundry_group}>{(p) => <Select {...p} value={v.laundry_group} onChange={(e) => { setGroupTouched(true); set("laundry_group", e.target.value); }} placeholder="Pilih kelompok" options={LAUNDRY_GROUPS} />}</Field>
            <Field label="Kondisi" error={errors.condition}>{(p) => <Select {...p} value={v.condition} onChange={(e) => set("condition", e.target.value)} options={CONDITIONS} />}</Field>
            <Field label="Lokasi penyimpanan" error={errors.location}>{(p) => <Select {...p} value={v.location} onChange={(e) => set("location", e.target.value)} options={LOCATIONS} />}</Field>
          </div>
        </Card>
        <Card title="Pembelian & catatan">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal pembelian" optional error={errors.purchase_date}>{(p) => <Input {...p} type="date" max={today} value={v.purchase_date ?? ""} onChange={(e) => set("purchase_date", e.target.value || null)} />}</Field>
            <Field label="Harga pembelian" optional error={errors.purchase_price}>{(p) => <MoneyInput {...p} value={v.purchase_price} onChange={(n) => set("purchase_price", n)} />}</Field>
            <Field label="Perkiraan total umur pakai" optional error={errors.expected_wears} hint="Berapa kali kira-kira pakaian ini bisa dipakai sampai usang. Dipakai untuk estimasi umur di Statistics." className="sm:col-span-2">
              {(p) => <Input {...p} type="number" min={1} max={10000} inputMode="numeric" placeholder="mis. 150" value={v.expected_wears ?? ""} onChange={(e) => set("expected_wears", intOrNull(e.target.value))} />}
            </Field>
            <Field label="Catatan pribadi" optional error={errors.notes} className="sm:col-span-2">{(p) => <Textarea {...p} maxLength={1000} value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />}</Field>
          </div>
        </Card>
        <div className="flex justify-end gap-2">
          <LinkButton href={id ? `/closet/${id}` : wishlistId ? "/wishlist" : "/closet"} variant="secondary">Batal</LinkButton>
          <Button type="submit" loading={pending}>{id ? "Simpan perubahan" : "Tambah ke lemari"}</Button>
        </div>
      </div>
    </form>
  );
}
