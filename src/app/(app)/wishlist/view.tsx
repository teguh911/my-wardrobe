"use client";

import { ExternalLink, Heart, Pencil, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { deleteWishlist, saveWishlist } from "@/app/actions";
import { ItemPhoto } from "@/components/garment";
import { useAction } from "@/components/hooks";
import { ColorPicker, PhotoUpload } from "@/components/photo-upload";
import { Button, buttonClass, LinkButton } from "@/components/ui/button";
import { ConfirmButton, Dialog } from "@/components/ui/dialog";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/field";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { CATEGORIES, categoryLabel, colorOf, COLORS, labelOf, PRIORITIES } from "@/lib/constants";
import { rupiah } from "@/lib/format";
import type { WishlistItem } from "@/lib/types";
import { fieldErrors, wishlistSchema, type WishlistInput } from "@/lib/validation";

const EMPTY: WishlistInput = { name: "", photo_id: null, category: "", color: "", estimated_price: null, product_url: null, priority: "sedang", notes: null };

export function WishlistView({ items }: { items: WishlistItem[] }) {
  const { run, pending } = useAction();
  const [editing, setEditing] = useState<WishlistItem | "new" | null>(null);
  const wanted = items.filter((i) => !i.purchased_at);
  const bought = items.filter((i) => i.purchased_at);
  const total = wanted.reduce((n, i) => n + (i.estimated_price ?? 0), 0);
  const add = <Button onClick={() => setEditing("new")}><Plus /> Tambah wishlist</Button>;
  return (
    <>
      <PageHeader title="Wishlist" description={wanted.length ? `${wanted.length} pakaian ingin dibeli${total ? `, perkiraan ${rupiah(total)}` : ""}` : undefined} actions={add} />
      {wanted.length === 0 ? <EmptyState icon={Heart} title="Belum ada yang ingin dibeli" action={add}>Catat incaran Anda, lalu pindahkan ke lemari setelah dibeli.</EmptyState> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {wanted.map((i) => (
            <li key={i.id} className="flex min-w-0 gap-4 rounded-2xl border border-transparent bg-surface p-4 shadow-card">
              <ItemPhoto item={i} alt={i.name} className="w-24 shrink-0 self-start" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{i.name}</p><Badge tone={i.priority === "tinggi" ? "clay" : i.priority === "sedang" ? "sand" : "neutral"}>Prioritas {labelOf(PRIORITIES, i.priority).toLowerCase()}</Badge></div>
                <p className="text-sm text-ink-2">{categoryLabel(i.category)}, {colorOf(i.color).label.toLowerCase()}</p>
                {i.estimated_price !== null && <p className="mt-1 text-sm font-medium">{rupiah(i.estimated_price)}</p>}
                {i.notes && <p className="mt-1 text-sm whitespace-pre-wrap">{i.notes}</p>}
                <div className="mt-3 flex flex-wrap gap-1">
                  <LinkButton size="sm" href={`/closet/new?wishlist=${i.id}`}><ShoppingBag /> Sudah dibeli</LinkButton>
                  {i.product_url && <a href={i.product_url} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary", size: "sm" })}><ExternalLink /> Produk</a>}
                  <Button size="sm" variant="ghost" onClick={() => setEditing(i)}><Pencil /> Edit</Button>
                  <ConfirmButton size="sm" variant="dangerGhost" danger pending={pending} title={`Hapus "${i.name}" dari wishlist?`} description="Bisa diurungkan setelahnya." confirmLabel="Hapus" onConfirm={() => run(() => deleteWishlist(i.id))}><Trash2 /> Hapus</ConfirmButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {bought.length > 0 && (
        <Card title="Sudah dibeli" className="mt-6">
          <ul className="divide-y divide-line">{bought.map((i) => <li key={i.id} className="flex items-center gap-3 py-2.5"><ItemPhoto item={i} className="w-10 shrink-0" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{i.name}</span>{i.item_id ? <Link href={`/closet/${i.item_id}`} className="text-sm underline underline-offset-4">Lihat di lemari</Link> : <span className="text-sm text-ink-2">Sudah tidak di lemari</span>}</li>)}</ul>
        </Card>
      )}
      {editing && <WishlistDialog item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function WishlistDialog({ item, onClose }: { item: WishlistItem | null; onClose: () => void }) {
  const { run, pending } = useAction();
  const [v, setV] = useState<WishlistInput>(item ? { name: item.name, photo_id: item.photo_id, category: item.category, color: item.color, estimated_price: item.estimated_price, product_url: item.product_url, priority: item.priority, notes: item.notes } : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof WishlistInput>(k: K, value: WishlistInput[K]) => { setV({ ...v, [k]: value }); setErrors(({ [k]: _, ...r }) => r); };
  const save = () => {
    const p = wishlistSchema.safeParse(v);
    if (!p.success) return setErrors(fieldErrors(p.error));
    void run(() => saveWishlist(item?.id ?? null, v), { onSuccess: onClose });
  };
  return (
    <Dialog open wide onClose={onClose} title={item ? "Edit wishlist" : "Tambah wishlist"} footer={<><Button variant="secondary" onClick={onClose}>Batal</Button><Button loading={pending} onClick={save}>Simpan</Button></>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Nama pakaian" error={errors.name} className="sm:col-span-2">{(p) => <Input {...p} maxLength={100} value={v.name} onChange={(e) => set("name", e.target.value)} />}</Field>
        <Field label="Kategori" error={errors.category}>{(p) => <Select {...p} value={v.category} onChange={(e) => set("category", e.target.value)} placeholder="Pilih kategori" options={CATEGORIES} />}</Field>
        <Field label="Prioritas" error={errors.priority}>{(p) => <Select {...p} value={v.priority} onChange={(e) => set("priority", e.target.value)} options={PRIORITIES} />}</Field>
        <div className="sm:col-span-2"><ColorPicker value={v.color} onChange={(c) => set("color", c)} colors={COLORS} error={errors.color} /></div>
        <Field label="Harga perkiraan" optional error={errors.estimated_price}>{(p) => <MoneyInput {...p} value={v.estimated_price} onChange={(n) => set("estimated_price", n)} />}</Field>
        <Field label="Link produk" optional error={errors.product_url}>{(p) => <Input {...p} type="url" placeholder="https://" value={v.product_url ?? ""} onChange={(e) => set("product_url", e.target.value)} />}</Field>
        <Field label="Catatan" optional error={errors.notes} className="sm:col-span-2">{(p) => <Textarea {...p} maxLength={1000} value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />}</Field>
        <PhotoUpload value={v.photo_id} onChange={(id) => set("photo_id", id)} label="Foto referensi" />
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
