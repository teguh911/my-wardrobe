"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { STAGE_LABEL } from "@/lib/constants";
import type { ActionResult, AfterWear } from "@/lib/types";
import {
  basketSchema, idList, idSchema, initialStatusSchema, itemSchema,
  type advanceSchema, type batchSchema, type ItemInput, type manualStatusSchema, type planSchema, type repairSchema, type SettingsPatch, type wearSchema, type WishlistInput,
} from "@/lib/validation";
import { authEnabled, checkPassword, createSession, isValidSession, SESSION_COOKIE } from "@/server/auth";
import { AppError } from "@/server/errors";
import { lastUndo, mutate, undo } from "@/server/mutate";
import * as alerts from "@/server/services/alerts";
import { resetAll } from "@/server/services/backup";
import * as items from "@/server/services/items";
import * as laundry from "@/server/services/laundry";
import * as plans from "@/server/services/plans";
import { updateSettings } from "@/server/services/settings";
import * as wear from "@/server/services/wear";
import * as wishlist from "@/server/services/wishlist";

/** Pembungkus semua action: cek sesi, tangani error, segarkan halaman. */
async function run<T>(fn: () => { message: string; data?: T; undoId?: number | null }, refresh = true): Promise<ActionResult<T>> {
  if (!isValidSession((await cookies()).get(SESSION_COOKIE)?.value)) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  try {
    const r = fn();
    if (refresh) revalidatePath("/", "layout");
    return { ok: true, undoId: null, ...r };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Data tidak valid." };
    console.error(e);
    return { ok: false, error: "Terjadi kesalahan. Data tidak berubah, silakan coba lagi." };
  }
}
/** Seperti run, tetapi perubahannya bisa di-undo. `fn` mengembalikan pesan sukses. */
const change = <T = undefined>(label: string, fn: () => string | { message: string; data: T }, refresh = true) =>
  run<T>(() => {
    const before = lastUndo()?.id;
    const r = mutate(label, fn);
    const after = lastUndo()?.id ?? null;
    // Tidak ada perubahan nyata = tidak ada yang bisa di-undo.
    return { ...(typeof r === "string" ? { message: r } : r), undoId: after === before ? null : after };
  }, refresh);
const count = (n: number) => `${n} pakaian`;

// --- Lemari ---
export const createItem = async (input: ItemInput, status: string, wishlistId?: string) =>
  change("Menambah pakaian", () => {
    const data = itemSchema.parse(input);
    const id = items.insertItem(data, initialStatusSchema.parse(status));
    if (wishlistId) wishlist.markPurchased(idSchema.parse(wishlistId), id);
    return { message: `"${data.name}" ditambahkan ke lemari`, data: { id } };
  });
export const editItem = async (id: string, input: ItemInput) =>
  change("Mengubah data pakaian", () => {
    items.updateItem(idSchema.parse(id), itemSchema.parse(input));
    return "Perubahan disimpan";
  });
export const removeItem = async (id: string) =>
  change("Menghapus pakaian", () => {
    items.deleteItem(idSchema.parse(id));
    return "Pakaian dihapus. Riwayatnya tetap tersimpan";
    // Halaman detailnya sudah tidak ada; klien pindah ke /closet lalu menyegarkan sendiri.
  }, false);
export const archiveItem = async (id: string, archived: boolean) =>
  change(archived ? "Mengarsipkan pakaian" : "Mengaktifkan pakaian", () => {
    items.setArchived(idSchema.parse(id), archived === true);
    return archived ? "Pakaian diarsipkan" : "Pakaian aktif kembali";
  });
export const correctStatus = async (input: z.input<typeof manualStatusSchema>) =>
  change("Koreksi status", () => {
    items.correctStatus(input);
    return "Status dikoreksi";
  });

// --- Pemakaian ---
export const logWear = async (input: z.input<typeof wearSchema>) =>
  change("Mencatat pemakaian", () => {
    const r = wear.logWear(input);
    const message = r.recorded ? `${count(r.recorded)} dicatat dipakai` : "Pemakaian ini sudah tercatat sebelumnya";
    return { message: r.atLimit.length ? `${message}. Perlu dicuci: ${r.atLimit.join(", ")}` : message, data: r };
  });
export const removeWear = async (id: string) =>
  change("Menghapus catatan pemakaian", () => {
    wear.removeWear(idSchema.parse(id));
    return "Catatan pemakaian dihapus";
  });
export const decideAfterWear = async (itemIds: string[], choice: AfterWear) =>
  change("Keputusan setelah dipakai", () => {
    wear.decideAfterWear({ item_ids: itemIds, choice });
    return { reuse: "Disimpan untuk dipakai lagi", airing: "Mulai diangin-anginkan", laundry: "Masuk keranjang cucian" }[choice];
  });

// --- Laundry ---
export const addToBasket = async (itemIds: string[], reason: string) =>
  change("Memasukkan ke keranjang", () => {
    const d = basketSchema.parse({ item_ids: itemIds, reason });
    const n = items.addToBasket(d.item_ids, d.reason);
    return n ? `${count(n)} masuk keranjang` : "Pakaian sudah ada di keranjang";
  });
export const removeFromBasket = async (entryIds: string[]) =>
  change("Mengeluarkan dari keranjang", () => {
    laundry.removeFromBasket(idList.parse(entryIds));
    return "Dikeluarkan dari keranjang";
  });
export const createBatch = async (input: z.input<typeof batchSchema>) =>
  change("Menyiapkan cucian", () => {
    laundry.createBatch(input);
    return `${count(input.entry_ids.length)} siap dicuci`;
  });
export const cancelBatch = async (id: string) =>
  change("Membatalkan cucian", () => {
    laundry.cancelBatch(idSchema.parse(id));
    return "Dibatalkan, pakaian kembali ke keranjang";
  });
export const advanceBatch = async (input: z.input<typeof advanceSchema>) =>
  change(`Tahap laundry: ${STAGE_LABEL[input.to] ?? ""}`, () => {
    const n = laundry.advanceBatch(input);
    return input.to === "DONE" ? `${count(n)} bersih dan kembali tersedia` : `Tahap: ${STAGE_LABEL[input.to]}`;
  });

// --- Rencana ---
export const savePlan = async (input: z.input<typeof planSchema>) =>
  change("Menyimpan outfit", () => {
    plans.savePlan(input);
    return input.date ? "Rencana outfit disimpan" : "Outfit favorit disimpan";
  });
export const deletePlan = async (id: string) =>
  change("Menghapus outfit", () => {
    plans.deletePlan(idSchema.parse(id));
    return "Outfit dihapus";
  });

// --- Wishlist & perbaikan ---
export const saveWishlist = async (id: string | null, input: WishlistInput) =>
  change("Menyimpan wishlist", () => {
    wishlist.saveWishlist(id, input);
    return "Wishlist disimpan";
  });
export const deleteWishlist = async (id: string) =>
  change("Menghapus wishlist", () => {
    wishlist.deleteWishlist(idSchema.parse(id));
    return "Dihapus dari wishlist";
  });
export const addRepair = async (input: z.input<typeof repairSchema>) =>
  change("Menandai perbaikan", () => {
    wishlist.addRepair(input);
    return "Perbaikan dicatat";
  });
export const completeRepair = async (id: string) =>
  change("Menyelesaikan perbaikan", () => {
    wishlist.completeRepair(idSchema.parse(id));
    return "Perbaikan selesai";
  });
export const deleteRepair = async (id: string) =>
  change("Menghapus perbaikan", () => {
    wishlist.deleteRepair(idSchema.parse(id));
    return "Catatan perbaikan dihapus";
  });

// --- Sistem ---
export const saveSettings = async (patch: SettingsPatch) =>
  run(() => {
    updateSettings(patch);
    return { message: "Pengaturan disimpan" };
  });
export const undoLast = async (id?: number) =>
  run(() => {
    const target = id ?? lastUndo()?.id;
    if (!target) throw new AppError("Tidak ada tindakan yang bisa dibatalkan.");
    return { message: `Dibatalkan: ${undo(target)}` };
  });
export const dismissAlerts = async (keys: string[]) =>
  run(() => {
    alerts.dismissAlerts(z.array(z.string().max(200)).max(100).parse(keys));
    return { message: "Pengingat ditutup" };
  });
export const resetData = async (phrase: string) =>
  run(() => {
    resetAll(phrase);
    return { message: "Semua data dihapus" };
  });

export async function login(_: string | null, form: FormData): Promise<string | null> {
  if (authEnabled()) {
    if (!checkPassword(String(form.get("password") ?? ""))) {
      await new Promise((r) => setTimeout(r, 1000));
      return "Kata sandi salah.";
    }
    const s = createSession();
    // Tanpa "secure" agar tetap bisa dipakai lewat http di jaringan rumah.
    (await cookies()).set(SESSION_COOKIE, s.value, { httpOnly: true, sameSite: "lax", path: "/", maxAge: s.maxAge });
  }
  redirect("/");
}
export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
