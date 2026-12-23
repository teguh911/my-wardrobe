import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dateIn, zonedToDate } from "@/lib/date";
import { colorMatch, recommendOutfit } from "@/lib/recommend";
import { RESET_PHRASE, slotOf } from "@/lib/constants";
import type { ItemInput } from "@/lib/validation";
import { itemSchema } from "@/lib/validation";
import { closeDb, getDb } from "@/server/db";
import { lastUndo, mutate, undo } from "@/server/mutate";
import { dismissAlerts, visibleAlerts } from "@/server/services/alerts";
import { exportCsv, exportJson, importJson, resetAll, savePhoto, readPhoto } from "@/server/services/backup";
import { calendarDays } from "@/server/services/calendar";
import * as items from "@/server/services/items";
import * as laundry from "@/server/services/laundry";
import * as plans from "@/server/services/plans";
import { getSettings, updateSettings } from "@/server/services/settings";
import { getStats } from "@/server/services/stats";
import * as wear from "@/server/services/wear";
import * as wishlist from "@/server/services/wishlist";

let dir: string;
const at = (day: string, time = "10:00") => vi.setSystemTime(zonedToDate(day, time, "Asia/Jakarta"));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at("2026-03-02"); // Senin
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-"));
  process.env.DATA_DIR = dir;
});
afterEach(() => {
  closeDb();
  vi.useRealTimers();
  fs.rmSync(dir, { recursive: true, force: true });
});

const base: ItemInput = {
  name: "Kaus hitam", photo_id: null, category: "tshirt", subcategory: null, color: "hitam", brand: null, size: "M", purchase_date: null,
  purchase_price: null, condition: "baik", location: "lemari_utama", max_wears: null, expected_wears: null, laundry_group: "gelap", notes: null,
};
const add = (o: Partial<ItemInput> = {}, status: "CLEAN" | "LAUNDRY" = "CLEAN") => mutate("tambah", () => items.insertItem(itemSchema.parse({ ...base, ...o }), status));
let seq = 0;
const wearIt = (ids: string[], date: string, extra: { repeat_ids?: string[]; request_id?: string; plan_id?: string } = {}) =>
  mutate("pakai", () => wear.logWear({ date, item_ids: ids, request_id: `request-${++seq}`, ...extra }));
const decide = (ids: string[], choice: "reuse" | "airing" | "laundry") => mutate("putus", () => wear.decideAfterWear({ item_ids: ids, choice }));
const wash = (ids: string[]) => {
  const entry_ids = laundry.basket().filter((e) => ids.includes(e.item_id)).map((e) => e.id);
  const batch_id = mutate("siap", () => laundry.createBatch({ entry_ids }));
  for (const [from, to] of [["READY_TO_WASH", "WASHING"], ["WASHING", "DRYING"], ["DRYING", "DONE"]] as const) mutate(to, () => laundry.advanceBatch({ batch_id, from, to }));
  return batch_id;
};
const get = (id: string) => items.getItemView(id)!;
const dump = () => JSON.stringify(["clothing_items", "wear_logs", "daily_outfits", "daily_outfit_items", "laundry_items", "laundry_batches", "laundry_history", "status_logs", "outfit_plans", "outfit_plan_items"].map((t) => getDb().prepare(`SELECT * FROM ${t} ORDER BY id`).all()));

describe("pemakaian", () => {
  it("mencatat riwayat, menambah hitungan, dan mengubah status", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    expect(get(id)).toMatchObject({ status: "WORN", wear_count: 1, total_wears: 1, last_worn: "2026-03-02" });
  });
  it("tidak dobel karena klik ganda, request sama, maupun request berbeda", () => {
    const id = add();
    wearIt([id], "2026-03-02", { request_id: "request-same" });
    wearIt([id], "2026-03-02", { request_id: "request-same" });
    expect(wearIt([id], "2026-03-02")).toMatchObject({ recorded: 0, skipped: ["Kaus hitam"] });
    expect(get(id).wear_count).toBe(1);
  });
  it("mencatat pemakaian ulang di hari yang sama hanya bila diminta, dan itu pun sekali per request", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    wearIt([id], "2026-03-02", { repeat_ids: [id], request_id: "request-repeat" });
    wearIt([id], "2026-03-02", { repeat_ids: [id], request_id: "request-repeat" });
    expect(get(id)).toMatchObject({ wear_count: 2, total_wears: 2 });
    expect(wear.outfitOn("2026-03-02")!.items).toHaveLength(1);
    expect(wear.outfitOn("2026-03-02")!.items[0].times).toBe(2);
  });
  it("tetap menambah hitungan setelah airing, dan tidak kembali CLEAN", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    decide([id], "airing");
    expect(get(id).status).toBe("AIRING");
    at("2026-03-03");
    wearIt([id], "2026-03-03");
    expect(get(id)).toMatchObject({ status: "WORN", wear_count: 2 });
    decide([id], "reuse");
    expect(get(id)).toMatchObject({ status: "STORED", wear_count: 2 });
  });
  it("melaporkan batas dan menolak tanggal yang belum tiba", () => {
    const id = add({ max_wears: 1 });
    expect(wearIt([id], "2026-03-02").atLimit).toEqual(["Kaus hitam"]);
    expect(() => wearIt([id], "2026-03-03")).toThrow(/belum tiba/);
  });
  it("kaus kaki dan pakaian dalam hanya sekali pakai", () => {
    const id = add({ name: "Kaus kaki", category: "kaus_kaki", max_wears: 9 });
    expect(get(id)).toMatchObject({ limit: 1, max_wears: null });
    wearIt([id], "2026-03-02");
    expect(() => decide([id], "reuse")).toThrow(/sekali pakai/);
    expect(() => decide([id], "airing")).toThrow(/sekali pakai/);
    at("2026-03-03");
    expect(() => wearIt([id], "2026-03-03")).toThrow(/sekali pakai/);
    decide([id], "laundry");
    expect(get(id).status).toBe("LAUNDRY");
  });
  it("menghapus catatan yang salah mengembalikan hitungan dan status", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    mutate("hapus", () => wear.removeWear(wear.outfitOn("2026-03-02")!.items[0].id));
    expect(get(id)).toMatchObject({ status: "CLEAN", wear_count: 0, total_wears: 0 });
    expect(wear.outfitOn("2026-03-02")).toBeNull();
  });
  it("mencatat hari lampau sebelum pencucian tidak mengubah hitungan sekarang", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    decide([id], "laundry");
    at("2026-03-04");
    wash([id]);
    at("2026-03-05");
    wearIt([id], "2026-03-03");
    expect(get(id)).toMatchObject({ status: "CLEAN", wear_count: 0, total_wears: 2 });
  });
  it("satu item gagal membatalkan seluruh outfit", () => {
    const a = add();
    const b = add({ name: "Kotor" }, "LAUNDRY");
    expect(() => wearIt([a, b], "2026-03-02")).toThrow(/Kotor/);
    expect(get(a).wear_count).toBe(0);
    expect(wear.outfitOn("2026-03-02")).toBeNull();
  });
});

describe("batas pemakaian", () => {
  it("mengikuti kategori, jeans, lalu batas item; riwayat lama tidak berubah", () => {
    const id = add();
    const jeans = add({ name: "Jeans", category: "celana_panjang", subcategory: "Jeans" });
    expect([get(id).limit, get(jeans).limit]).toEqual([3, 4]);
    wearIt([id], "2026-03-02");
    updateSettings({ default_limits: { tshirt: 5, kaus_kaki: 7 } });
    expect(get(id).limit).toBe(5);
    expect(getSettings().default_limits.kaus_kaki).toBe(1);
    expect(items.wearHistory(id)[0].limit_at_time).toBe(3);
    mutate("edit", () => items.updateItem(id, itemSchema.parse({ ...base, max_wears: 2 })));
    expect(get(id)).toMatchObject({ limit: 2, wear_count: 1 });
  });
});

describe("laundry", () => {
  it("menjalankan tahap berurutan, mereset hitungan, dan menyimpan riwayat", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    decide([id], "laundry");
    const batch_id = mutate("siap", () => laundry.createBatch({ entry_ids: [laundry.basket()[0].id] }));
    const go = (from: "READY_TO_WASH" | "WASHING" | "DRYING" | "IRONING", to: "WASHING" | "DRYING" | "IRONING" | "DONE") => mutate(to, () => laundry.advanceBatch({ batch_id, from, to }));
    expect(() => go("READY_TO_WASH", "DONE")).toThrow();
    go("READY_TO_WASH", "WASHING");
    expect(() => go("READY_TO_WASH", "WASHING")).toThrow(/sudah di tahap/);
    expect(() => wearIt([id], "2026-03-02", { repeat_ids: [id] })).toThrow(/tidak tersedia/);
    go("WASHING", "DRYING");
    expect(get(id).status).toBe("DRYING");
    go("DRYING", "IRONING");
    at("2026-03-02", "15:30");
    go("IRONING", "DONE");
    expect(get(id)).toMatchObject({ status: "CLEAN", wear_count: 0, total_wears: 1 });
    expect(items.washHistory(id)[0]).toMatchObject({ wears_before_wash: 1, duration_minutes: 330 });
    expect(laundry.washRecords()[0].items).toHaveLength(1);
  });
  it("keranjang tidak dobel dan bisa dikoreksi ke status sebelumnya", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    expect(mutate("k", () => items.addToBasket([id], "Berbau"))).toBe(1);
    expect(mutate("k", () => items.addToBasket([id], "Berbau"))).toBe(0);
    mutate("keluar", () => laundry.removeFromBasket([laundry.basket()[0].id]));
    expect(get(id)).toMatchObject({ status: "WORN", wear_count: 1 });
  });
  it("membatalkan batch mengembalikan isi ke keranjang", () => {
    add({}, "LAUNDRY");
    const b = mutate("siap", () => laundry.createBatch({ entry_ids: [laundry.basket()[0].id] }));
    expect(laundry.basket()).toHaveLength(0);
    mutate("batal", () => laundry.cancelBatch(b));
    expect(laundry.basket()).toHaveLength(1);
  });
});

describe("jadwal", () => {
  it("menghitung jadwal, jatuh tempo, mencuci lebih awal, dan perubahan hari", () => {
    const id = add({}, "LAUNDRY");
    expect(laundry.schedule()).toMatchObject({ nextDay: "2026-03-08", due: false });
    at("2026-03-08", "07:59");
    expect(laundry.schedule().due).toBe(false);
    at("2026-03-08", "08:00");
    expect(laundry.schedule()).toMatchObject({ nextDay: "2026-03-08", due: true });
    updateSettings({ laundry_days: [3] });
    expect(laundry.schedule()).toMatchObject({ nextDay: "2026-03-11", due: false });
    at("2026-03-10");
    wash([id]);
    mutate("k", () => items.addToBasket([id], "Terkena noda"));
    at("2026-03-11", "09:00");
    expect(laundry.schedule()).toMatchObject({ nextDay: "2026-03-18", due: false });
  });
  it("memakai tanggal Jakarta di sekitar tengah malam", () => {
    expect(dateIn("Asia/Jakarta", "2026-03-01T17:00:00Z")).toBe("2026-03-02");
    expect(dateIn("Asia/Jakarta", "2026-03-01T16:59:59Z")).toBe("2026-03-01");
    expect(zonedToDate("2026-03-02", "08:00", "Asia/Jayapura").toISOString()).toBe("2026-03-01T23:00:00.000Z");
  });
});

describe("koreksi manual", () => {
  it("dicatat, dan keranjang mengikuti status", () => {
    const id = add();
    const fix = (status: "LAUNDRY" | "STORED" | "CLEAN", wear_count: number) => mutate("koreksi", () => items.correctStatus({ item_id: id, status, wear_count, note: "tes" }));
    fix("LAUNDRY", 2);
    expect(laundry.basket()).toHaveLength(1);
    fix("STORED", 2);
    expect(laundry.basket()).toHaveLength(0);
    expect(items.statusHistory(id)[0]).toMatchObject({ source: "manual", from_status: "LAUNDRY", to_status: "STORED", note: "Koreksi manual: tes" });
    expect(() => fix("CLEAN", 2)).toThrow();
  });
});

describe("undo", () => {
  it("mengembalikan setiap tindakan ke keadaan persis sebelumnya", () => {
    const id = add({ notes: "kutip ' dan\nbaris baru; DROP TABLE" });
    const top2 = add({ name: "Lain" });
    const snaps: string[] = [];
    const step = (fn: () => unknown) => { snaps.push(dump()); at("2026-03-02", `11:${String(snaps.length).padStart(2, "0")}`); fn(); };
    step(() => wearIt([id], "2026-03-02"));
    step(() => mutate("rencana", () => plans.savePlan({ date: "2026-03-03", is_favorite: false, item_ids: [top2] })));
    step(() => decide([id], "laundry"));
    let b = "";
    step(() => { b = mutate("siap", () => laundry.createBatch({ entry_ids: [laundry.basket()[0].id] })); });
    step(() => mutate("cuci", () => laundry.advanceBatch({ batch_id: b, from: "READY_TO_WASH", to: "WASHING" })));
    step(() => mutate("jemur", () => laundry.advanceBatch({ batch_id: b, from: "WASHING", to: "DRYING" })));
    step(() => mutate("selesai", () => laundry.advanceBatch({ batch_id: b, from: "DRYING", to: "DONE" })));
    step(() => mutate("hapus", () => items.deleteItem(id)));
    step(() => mutate("hapus", () => items.deleteItem(top2)));
    while (snaps.length) {
      undo(lastUndo()!.id);
      expect(dump()).toBe(snaps.pop());
    }
    expect((getDb().pragma("foreign_key_check") as unknown[]).length).toBe(0);
  });
  it("klik ganda hanya membatalkan satu tindakan", () => {
    add();
    add({ name: "B" });
    const id = lastUndo()!.id;
    undo(id);
    expect(() => undo(id)).toThrow();
    expect(items.listItems()).toHaveLength(1);
  });
});

describe("hapus & arsip", () => {
  it("menghapus pakaian mempertahankan riwayat statistik", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    decide([id], "laundry");
    expect(() => mutate("h", () => items.deleteItem(id))).toThrow(/keranjang/);
    wash([id]);
    mutate("h", () => items.deleteItem(id));
    expect(getStats()).toMatchObject({ totalWears: 1, washes: 1, itemsWashed: 1 });
    expect(wear.outfitOn("2026-03-02")!.items[0]).toMatchObject({ item_id: null, item_name: "Kaus hitam" });
  });
  it("arsip tidak bisa dipakai tetapi riwayatnya ada", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    mutate("a", () => items.setArchived(id, true));
    expect(items.listItems()).toHaveLength(0);
    expect(items.listItems({ archived: true })[0].total_wears).toBe(1);
    expect(() => wearIt([id], "2026-03-02", { repeat_ids: [id] })).toThrow(/diarsipkan/);
  });
});

describe("rencana & rekomendasi", () => {
  it("menolak pakaian kotor, satu rencana per tanggal, dan menandai terpakai", () => {
    const a = add();
    const dirty = add({ name: "Kotor" }, "LAUNDRY");
    const plan = (ids: string[]) => mutate("r", () => plans.savePlan({ date: "2026-03-03", is_favorite: false, item_ids: ids }));
    expect(() => plan([dirty])).toThrow(/tidak tersedia/);
    const id = plan([a]);
    expect(plan([a])).toBe(id);
    at("2026-03-03");
    wearIt([a], "2026-03-03", { plan_id: id });
    expect(plans.planOn("2026-03-03")!.used_at).not.toBeNull();
    expect(() => mutate("r", () => plans.savePlan({ date: "2026-03-01", is_favorite: false, item_ids: [a] }))).toThrow();
  });
  it("outfit acak selalu masuk akal dan hanya dari pakaian tersedia", () => {
    add(); add({ name: "Kemeja", category: "kemeja", color: "biru" }); add({ name: "Merah", color: "merah" });
    add({ name: "Chino", category: "celana_panjang", subcategory: "Chino", color: "beige" });
    add({ name: "Pendek", category: "celana_pendek", color: "hijau" });
    add({ name: "Piyama", category: "tidur" }); add({ name: "Kotor" }, "LAUNDRY");
    const worn = add({ name: "Habis", max_wears: 1 });
    mutate("k", () => items.correctStatus({ item_id: worn, status: "STORED", wear_count: 1, note: null }));
    const broken = add({ name: "Rusak" });
    mutate("p", () => wishlist.addRepair({ item_id: broken, type: "jahit", description: null }));
    for (let i = 0; i < 300; i++) {
      const r = recommendOutfit(items.listItems(), { style: i % 2 ? "santai" : "rapi", today: "2026-03-02" });
      if (!("items" in r)) throw new Error("kosong");
      const slots = r.items.map(slotOf);
      expect(slots.filter((s) => s === "top")).toHaveLength(1);
      expect(slots.filter((s) => s === "bottom")).toHaveLength(1);
      expect(new Set(slots).size).toBe(slots.length);
      expect(r.items.some((x) => ["Piyama", "Kotor", "Habis", "Rusak"].includes(x.name))).toBe(false);
      if (i % 2 === 0) expect(r.items.map((x) => x.name)).toEqual(expect.arrayContaining(["Kemeja", "Chino"]));
    }
    expect(colorMatch("merah", "hijau")).toBeLessThan(colorMatch("merah", "beige"));
    expect(recommendOutfit([], { style: "santai", today: "2026-03-02" })).toEqual({ missing: "atasan dan bawahan" });
  });
});

describe("pengingat", () => {
  const kinds = () => visibleAlerts().map((a) => a.key.split(":").slice(0, 2).join(":"));
  it("muncul sesuai keadaan dan bisa ditutup", () => {
    const id = add({ max_wears: 1 });
    expect(kinds()).toEqual([]);
    wearIt([id], "2026-03-02");
    expect(visibleAlerts().map((a) => a.kind)).toEqual(["limit"]);
    dismissAlerts(visibleAlerts().map((a) => a.key));
    expect(visibleAlerts()).toEqual([]);
    at("2026-03-02", "19:00");
    expect(visibleAlerts().map((a) => a.kind)).toEqual(["plan"]);
    at("2026-03-03", "11:00");
    expect(visibleAlerts().map((a) => a.kind)).toEqual(["worn"]);
    decide([id], "laundry");
    const b = mutate("s", () => laundry.createBatch({ entry_ids: [laundry.basket()[0].id] }));
    mutate("w", () => laundry.advanceBatch({ batch_id: b, from: "READY_TO_WASH", to: "WASHING" }));
    at("2026-03-03", "14:30");
    expect(kinds()).toEqual(["process:wash"]);
    mutate("d", () => laundry.advanceBatch({ batch_id: b, from: "WASHING", to: "DRYING" }));
    at("2026-03-04", "15:00");
    expect(kinds()).toEqual(["process:dry"]);
    at("2026-03-05", "15:00");
    expect(kinds()).toEqual(["process:drylong"]);
    updateSettings({ notifications: { ...getSettings().notifications, drying: false } });
    expect(kinds()).toEqual([]);
  });
  it("lama tidak dipakai dan backup", () => {
    add();
    at("2026-05-20");
    expect(visibleAlerts().map((a) => a.kind).sort()).toEqual(["backup", "unused"]);
  });
});

describe("kalender", () => {
  it("menempatkan kejadian pada tanggal Jakarta yang benar", () => {
    const id = add();
    wearIt([id], "2026-03-02");
    at("2026-03-03", "00:30"); // 2 Maret 17:30 UTC
    decide([id], "laundry");
    wash([id]);
    const days = Object.fromEntries(calendarDays("2026-03-01", "2026-03-08").map((d) => [d.date, d]));
    expect(days["2026-03-02"].outfit!.items).toHaveLength(1);
    expect(days["2026-03-02"].basket).toHaveLength(0);
    expect(days["2026-03-03"].basket).toHaveLength(1);
    expect(days["2026-03-03"].washes[0].items).toEqual(["Kaus hitam"]);
    expect([days["2026-03-01"].laundryDay, days["2026-03-08"].laundryDay]).toEqual([false, true]);
  });
});

describe("backup", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  it("ekspor lalu impor menghasilkan data dan foto yang sama", () => {
    const photo = savePhoto(png);
    const id = add({ photo_id: photo });
    wearIt([id], "2026-03-02");
    decide([id], "laundry");
    wash([id]);
    updateSettings({ user_name: "Tes", laundry_days: [2, 5] });
    const before = dump();
    const file = exportJson(true);
    expect(() => resetAll("hapus")).toThrow();
    resetAll(RESET_PHRASE);
    expect(items.listItems()).toHaveLength(0);
    expect(getSettings().user_name).toBe("");
    importJson(file);
    expect(dump()).toBe(before);
    expect(getSettings()).toMatchObject({ user_name: "Tes", laundry_days: [2, 5], last_backup_at: expect.any(String) });
    expect(readPhoto(photo)!.data.equals(png)).toBe(true);
    expect(lastUndo()).toBeNull();
  });
  it("berkas rusak tidak mengubah data", () => {
    add();
    const before = dump();
    const bad = JSON.parse(exportJson(true));
    bad.tables.clothing_items[0].status = "NGAWUR";
    for (const text of ["{", "{}", JSON.stringify(bad)]) expect(() => importJson(text)).toThrow();
    expect(dump()).toBe(before);
    expect(() => savePhoto(Buffer.from("<svg onload=alert(1)>"))).toThrow(/Format/);
  });
  it("CSV menetralkan rumus dan tanda kutip", () => {
    const id = add({ name: '=SUM(A1),"x"' });
    wearIt([id], "2026-03-02");
    expect(exportCsv("wear")).toContain(`"'=SUM(A1),""x"""`);
  });
});

describe("statistik & wishlist", () => {
  it("hanya memberi estimasi umur jika data cukup", () => {
    const id = add({ purchase_price: 100000, expected_wears: 20, max_wears: 50 });
    for (let d = 1; d <= 5; d++) { at(`2026-03-0${d + 1}`); wearIt([id], `2026-03-0${d + 1}`); }
    expect(getStats().lifespans).toEqual([]);
    at("2026-04-15");
    const [l] = getStats().lifespans;
    expect(l.costPerWear).toBe(20000);
    expect(l.remainingMonths).toBeCloseTo(15 / (5 / (44 / 30.44)), 5);
    expect(getStats()).toMatchObject({ wearsThisMonth: 0, wearsLastMonth: 5, avgWearsBeforeWash: null });
  });
  it("wishlist hanya bisa dipindahkan sekali", () => {
    mutate("w", () => wishlist.saveWishlist(null, { name: "Jaket", photo_id: null, category: "jaket", color: "hitam", estimated_price: 1, product_url: null, priority: "tinggi", notes: null }));
    const w = wishlist.listWishlist()[0];
    const item = add();
    mutate("p", () => wishlist.markPurchased(w.id, item));
    expect(() => mutate("p", () => wishlist.markPurchased(w.id, item))).toThrow();
    expect(() => wishlist.saveWishlist(null, { ...w, product_url: "javascript:alert(1)" })).toThrow();
  });
});
