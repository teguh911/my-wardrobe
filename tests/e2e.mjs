/**
 * Uji end-to-end terhadap build produksi (jalankan `npm run build` dulu).
 * Server dijalankan sendiri dengan database sementara; data Anda tidak tersentuh.
 * Butuh Playwright: npm i -D playwright && npx playwright install chromium
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const shots = path.resolve("tests/output");
fs.mkdirSync(shots, { recursive: true });
const root = process.cwd();

async function server(port, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wardrobe-e2e-"));
  const child = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(port)], { cwd: root, env: { ...process.env, DATA_DIR: dir, APP_PASSWORD: "", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 100 && !(await fetch(`http://localhost:${port}/login`).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 100));
  return { url: `http://localhost:${port}`, log: () => log, stop: () => { child.kill(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
const passed = [];
const step = async (name, fn) => {
  try { await fn(); passed.push(name); console.log(`  ✓ ${name}`); } catch (e) { console.error(`  ✗ ${name}`); throw e; }
};
const isoDay = (offset = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(Date.now() + offset * 86400000));

function track(page, errors) {
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/status of 40[01]/.test(m.text()) && errors.push(`console: ${m.text()}`));
}
const toast = (page, text) => page.locator("[data-sonner-toast]").filter({ hasText: text }).first().waitFor();

async function main(browser) {
  const s = await server(4311);
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, locale: "id-ID" });
    const page = await ctx.newPage();
    track(page, errors);
    const go = (p) => page.goto(s.url + p);
    const dialog = page.getByRole("dialog");
    const status = async (name) => { await go("/closet"); return (await page.getByRole("link").filter({ hasText: name }).last().innerText()).replace(/\s+/g, " "); };

    await step("dashboard kosong mengarahkan ke tambah pakaian", async () => {
      await go("/");
      await page.getByRole("link", { name: "Tambah pakaian pertama" }).click();
      await page.waitForURL("**/closet/new");
    });
    await step("validasi formulir", async () => {
      await page.getByRole("button", { name: "Tambah ke lemari" }).click();
      for (const t of ["Nama pakaian wajib diisi", "Pilih kategori", "Pilih warna", "Pilih salah satu"]) await page.getByRole("alert").filter({ hasText: t }).waitFor();
    });
    await step("tambah pakaian dengan foto", async () => {
      await page.getByLabel("Nama pakaian").fill("T-shirt hitam");
      await page.getByLabel("Kategori", { exact: true }).selectOption({ label: "T-shirt" });
      await page.getByRole("radio", { name: "Hitam" }).check();
      await page.getByText("Sudah bersih").click();
      await page.getByLabel("Harga pembelian").fill("150000");
      const png = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 300 } });
      await page.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
      await page.getByAltText("Pratinjau foto").waitFor();
      assert.equal(await page.getByLabel("Harga pembelian").inputValue(), "150.000");
      assert.equal(await page.getByLabel("Kelompok cucian").inputValue(), "gelap");
      await page.getByRole("button", { name: "Tambah ke lemari" }).dblclick();
      await page.waitForURL(/\/closet\/[0-9a-f-]{36}$/);
      await go("/closet");
      await page.getByText("1 pakaian aktif").waitFor();
    });
    await step("backup JSON, lalu impor data yang diperkaya", async () => {
      await go("/settings");
      const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Unduh backup JSON" }).click()]);
      const backup = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
      const base = backup.tables.clothing_items[0];
      assert.equal(backup.photos.length, 1);
      const add = (name, category, subcategory, color, laundry_group, extra = {}) => backup.tables.clothing_items.push({ ...base, id: `seed-${name}`, name, category, subcategory, color, laundry_group, photo_id: null, ...extra });
      add("Kemeja biru muda", "kemeja", "Lengan panjang", "biru_muda", "berwarna"); add("Kaus putih", "tshirt", null, "putih", "putih"); add("Polo olive", "polo", null, "olive", "berwarna");
      add("Jeans", "celana_panjang", "Jeans", "denim", "gelap"); add("Chino khaki", "celana_panjang", "Chino", "beige", "berwarna"); add("Celana pendek", "celana_pendek", "Santai", "abu", "berwarna");
      add("Hoodie abu", "hoodie", null, "abu", "gelap"); add("Jaket bomber navy", "jaket", "Bomber", "navy", "gelap"); add("Kaus kaki putih", "kaus_kaki", null, "putih", "putih"); add("Boxer", "pakaian_dalam", null, "hitam", "gelap");
      add("Topi", "lainnya", "Topi", "krem", "khusus"); add("Celana training", "olahraga", "Bawahan", "hitam", "gelap"); add("Jersey lari", "olahraga", "Atasan", "oranye", "berwarna"); add("Blazer", "formal", "Jas / blazer", "abu", "khusus");
      for (let d = 60; d >= 1; d -= 3) {
        const date = isoDay(-d), at = `${date}T03:00:00.000Z`, o = `o${d}`;
        backup.tables.daily_outfits.push({ id: o, date, notes: null, created_at: at, updated_at: at });
        for (const n of [d % 2 ? "Kaus putih" : "Polo olive", d % 4 ? "Jeans" : "Chino khaki"]) {
          const it = backup.tables.clothing_items.find((i) => i.name === n);
          backup.tables.daily_outfit_items.push({ id: `${o}-${n}`, outfit_id: o, item_id: it.id, item_name: n, category: it.category, after_wear: null, created_at: at, updated_at: at });
          backup.tables.wear_logs.push({ id: `w${o}-${n}`, item_id: it.id, outfit_id: o, item_name: n, category: it.category, worn_on: date, session: 1, counted: 1, wear_number: 1, limit_at_time: 3, prev_status: "CLEAN", request_id: `req-${o}`, created_at: at, updated_at: at });
        }
      }
      const file = (text) => ({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(text) });
      const input = page.locator('input[accept*="json"]');
      await input.setInputFiles(file('{"app":"lain"}'));
      await dialog.getByRole("button", { name: "Ganti data" }).click();
      await toast(page, "bukan backup My Wardrobe");
      await dialog.getByRole("button", { name: "Batal" }).click();
      await input.setInputFiles(file(JSON.stringify(backup)));
      await dialog.getByRole("button", { name: "Ganti data" }).click();
      await toast(page, "Backup dipulihkan: 15 pakaian");
      await page.waitForTimeout(1200);
      await go("/closet");
      await page.getByText("15 pakaian aktif").waitFor();
      assert.equal(await page.getByAltText("T-shirt hitam").evaluate((i) => i.naturalWidth > 0), true);
    });
    await step("cari, filter, urut, dan tampilan list", async () => {
      await page.getByLabel("Cari nama pakaian").fill("kaus");
      assert.equal(await page.locator("main li").count(), 2);
      await page.getByLabel("Cari nama pakaian").fill("");
      await page.getByRole("button", { name: "Filter" }).click();
      await page.getByLabel("Filter kategori").selectOption("celana_panjang");
      await page.getByLabel("Filter warna").selectOption("denim");
      assert.equal(await page.locator("main li").count(), 1);
      await page.getByRole("button", { name: "Hapus filter" }).click();
      await page.getByLabel("Urutkan").selectOption("most");
      assert.match(await page.locator("main li").first().innerText(), /Jeans/);
      await page.getByRole("button", { name: "List" }).click();
      await page.reload();
      await page.getByRole("button", { name: "List", pressed: true }).waitFor();
      await page.getByRole("button", { name: "Grid" }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${shots}/closet.png` });
    });
    await step("catat pemakaian; klik ganda tidak dobel", async () => {
      await go("/daily-wear");
      await page.getByRole("button", { name: "Pilih outfit" }).first().click();
      for (const n of ["T-shirt hitam", "Jeans", "Kaus kaki putih"]) await dialog.getByRole("button", { name: n }).click();
      await page.screenshot({ path: `${shots}/picker.png` });
      await dialog.getByRole("button", { name: /Konfirmasi dipakai/ }).dblclick();
      await toast(page, "3 pakaian dicatat dipakai. Perlu dicuci: Kaus kaki putih");
      assert.match(await status("T-shirt hitam"), /Dipakai .*1\/3/);
    });
    await step("undo dari header, lalu catat lagi", async () => {
      await page.getByRole("button", { name: /^Urungkan:/ }).click();
      await toast(page, "Dibatalkan: Mencatat pemakaian");
      assert.match(await status("T-shirt hitam"), /Bersih .*0\/3/);
      await go("/daily-wear");
      await page.getByRole("button", { name: "Pilih outfit" }).first().click();
      for (const n of ["T-shirt hitam", "Jeans", "Kaus kaki putih"]) await dialog.getByRole("button", { name: n }).click();
      await dialog.getByRole("button", { name: /Konfirmasi dipakai/ }).click();
      await dialog.waitFor({ state: "hidden" });
    });
    await step("tiga pilihan setelah dipakai; sekali pakai hanya ke keranjang", async () => {
      const row = (n) => page.locator("section").filter({ hasText: "Setelah dipakai" }).locator("li").filter({ hasText: n });
      assert.equal(await row("Kaus kaki putih").getByRole("button").count(), 1);
      await page.screenshot({ path: `${shots}/daily-wear.png`, fullPage: true });
      await row("Jeans").getByRole("button", { name: "Angin-anginkan" }).click();
      await row("Jeans").waitFor({ state: "detached" });
      await row("T-shirt hitam").getByRole("button", { name: "Masih layak" }).click();
      await row("T-shirt hitam").waitFor({ state: "detached" });
      await row("Kaus kaki putih").getByRole("button", { name: "Ke keranjang" }).click();
      await row("Kaus kaki putih").waitFor({ state: "detached" });
      assert.match(await status("T-shirt hitam"), /Tersimpan .*1\/3/);
      assert.match(await status("Jeans"), /Diangin-anginkan/);
    });
    await step("pakai ulang di hari yang sama lewat konfirmasi", async () => {
      await go("/daily-wear");
      await page.getByRole("button", { name: "Catat T-shirt hitam dipakai ulang" }).click();
      await dialog.getByRole("button", { name: "Catat dipakai ulang" }).click();
      await page.getByText("2 kali hari itu").waitFor();
      assert.match(await status("T-shirt hitam"), /2\/3/);
    });
    await step("laundry: isi keranjang, keluarkan, semua tahap sampai selesai", async () => {
      await go("/laundry");
      await page.getByRole("button", { name: "Isi keranjang" }).click();
      for (const n of ["T-shirt hitam", "Kaus putih", "Topi"]) await dialog.getByRole("button", { name: n }).click();
      await dialog.getByRole("button", { name: /Masukkan/ }).click();
      await toast(page, "3 pakaian masuk keranjang");
      await page.getByRole("button", { name: "Keluarkan Topi dari keranjang" }).click();
      await toast(page, "Dikeluarkan dari keranjang");
      await page.getByRole("button", { name: "Siapkan cucian" }).click();
      await dialog.getByRole("checkbox", { name: /^Gelap/ }).check();
      await dialog.getByText("Pakaian putih tercampur").waitFor();
      await dialog.getByRole("button", { name: "Siapkan 3 pakaian" }).click();
      await page.getByRole("button", { name: "Mulai mencuci" }).click();
      await page.getByRole("button", { name: "Selesai dicuci, jemur" }).waitFor();
      await page.screenshot({ path: `${shots}/laundry.png`, fullPage: true });
      assert.match(await status("T-shirt hitam"), /Dicuci/);
      await go("/daily-wear");
      await page.getByRole("button", { name: "Tambah pakaian" }).click();
      assert.equal(await dialog.getByRole("button", { name: "Kaus putih" }).count(), 0);
      await go("/laundry");
      await page.getByRole("button", { name: "Selesai dicuci, jemur" }).click();
      await page.getByRole("button", { name: "Sudah kering, setrika" }).click();
      await page.getByRole("button", { name: "Selesai", exact: true }).click();
      await dialog.getByLabel("Catatan").fill("Deterjen baru");
      await dialog.getByRole("button", { name: /Selesai, simpan/ }).click();
      await toast(page, "3 pakaian bersih");
      await page.locator("summary").first().click();
      await page.getByText("Catatan: Deterjen baru").waitFor();
      assert.match(await status("T-shirt hitam"), /Bersih .*0\/3/);
      await page.getByRole("link").filter({ hasText: "T-shirt hitam" }).last().click();
      await page.getByText("setelah 2 kali dipakai").waitFor();
      await page.screenshot({ path: `${shots}/item.png`, fullPage: true });
    });
    await step("perbaikan, koreksi manual, edit, arsip, hapus lalu undo", async () => {
      await page.getByRole("button", { name: "Tandai perbaikan" }).click();
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await page.getByText("Perlu perbaikan").first().waitFor();
      await page.getByRole("button", { name: "Selesai", exact: true }).click();
      await toast(page, "Perbaikan selesai");
      await page.getByRole("button", { name: "Koreksi status" }).click();
      await dialog.getByLabel("Status sebenarnya").selectOption("STORED");
      await dialog.getByLabel(/berapa kali/).fill("2");
      await dialog.getByRole("button", { name: "Simpan koreksi" }).click();
      await page.getByText("Koreksi manual").first().waitFor();
      await page.getByRole("link", { name: "Edit" }).click();
      await page.getByLabel("Batas pemakaian").fill("2");
      await page.getByRole("button", { name: "Simpan perubahan" }).click();
      await page.getByText("Sudah mencapai batas").waitFor();
      await page.getByRole("button", { name: "Arsipkan" }).click();
      await page.getByRole("button", { name: "Aktifkan lagi" }).click();
      await page.getByRole("button", { name: "Arsipkan" }).waitFor();
      await page.getByRole("button", { name: "Hapus", exact: true }).click();
      await dialog.getByRole("button", { name: "Hapus pakaian" }).click();
      await page.getByText("14 pakaian aktif").waitFor();
      await page.getByRole("button", { name: /^Urungkan: Menghapus/ }).click();
      await page.getByText("15 pakaian aktif").waitFor();
    });
    await step("planner: acak, rencanakan besok, favorit", async () => {
      await go("/planner");
      for (const g of ["Rapi", "Olahraga", "Santai"]) await page.getByRole("button", { name: g, exact: true }).click();
      await page.getByRole("button", { name: "Acak lagi" }).click();
      await page.screenshot({ path: `${shots}/planner.png` });
      await page.getByRole("button", { name: "Rencanakan", exact: true }).first().click();
      await dialog.getByLabel("Nama outfit").fill("Santai besok");
      await dialog.getByRole("button", { name: /Simpan rencana/ }).click();
      await toast(page, "Rencana outfit disimpan");
      await page.getByText("besok. Santai besok").waitFor();
      await page.getByRole("button", { name: "Jadikan favorit" }).first().click();
      await toast(page, "Outfit favorit disimpan");
      await page.getByRole("button", { name: "Jadwalkan" }).waitFor();
    });
    await step("rencana hari ini dikonfirmasi dari Daily Wear", async () => {
      await page.locator("li").filter({ hasText: "hari ini" }).getByRole("button", { name: "Rencanakan" }).click();
      await dialog.getByRole("button", { name: "Kemeja biru muda" }).click();
      await dialog.getByRole("button", { name: /Simpan rencana/ }).click();
      await dialog.waitFor({ state: "hidden" });
      await go("/daily-wear");
      await page.getByRole("button", { name: "Konfirmasi dipakai" }).click();
      await toast(page, "1 pakaian dicatat dipakai");
      await page.getByRole("button", { name: "Konfirmasi dipakai" }).waitFor({ state: "detached" });
    });
    await step("kalender bulan, minggu, dan detail tanggal", async () => {
      await go("/calendar");
      await page.getByRole("heading", { name: "Dicuci: 3 pakaian (selesai)" }).waitFor();
      await page.getByText("Kemeja biru muda").first().waitFor();
      await page.screenshot({ path: `${shots}/calendar.png`, fullPage: true });
      await page.getByRole("button", { name: "Minggu", exact: true }).click();
      await page.waitForURL(/view=week/);
      await page.screenshot({ path: `${shots}/calendar-week.png` });
      await page.getByRole("link", { name: "Berikutnya" }).click();
      await page.waitForURL((u) => u.searchParams.get("date") === isoDay(7));
    });
    await step("statistik cocok dengan catatan", async () => {
      await go("/statistics");
      const tile = async (n) => (await page.locator("dl > div").filter({ hasText: n }).locator("dd").first().innerText()).trim();
      assert.equal(await tile("Total pemakaian"), "45"); // 40 impor + 3 + 1 ulang + 1 rencana
      assert.equal(await tile("Proses pencucian"), "1");
      assert.equal(await tile("Rata-rata"), "2 kali");
      await page.screenshot({ path: `${shots}/statistics.png`, fullPage: true });
    });
    await step("wishlist dipindahkan ke lemari", async () => {
      await go("/wishlist");
      await page.getByRole("button", { name: "Tambah wishlist" }).first().click();
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await dialog.getByText("Nama pakaian wajib diisi").waitFor();
      await dialog.getByLabel("Nama pakaian").fill("Sweater rajut");
      await dialog.getByLabel("Kategori").selectOption("sweater");
      await dialog.getByRole("radio", { name: "Krem" }).check();
      await dialog.getByLabel("Harga perkiraan").fill("350000");
      await dialog.getByLabel("Link produk").fill("https://example.com/sweater");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await page.getByRole("link", { name: "Produk" }).waitFor();
      await page.screenshot({ path: `${shots}/wishlist.png` });
      await page.getByRole("link", { name: "Sudah dibeli" }).click();
      assert.equal(await page.getByLabel("Harga pembelian").inputValue(), "350.000");
      await page.getByText("Perlu dicuci dulu").click();
      await page.getByRole("button", { name: "Tambah ke lemari" }).click();
      await page.waitForURL(/\/closet\/[0-9a-f-]{36}$/);
      await page.getByText("Di keranjang cucian").waitFor();
      await go("/wishlist");
      await page.getByRole("link", { name: "Lihat di lemari" }).waitFor();
    });
    await step("settings: profil, jadwal, batas, tema, ekspor CSV", async () => {
      await go("/settings");
      const card = (t) => page.locator("section").filter({ has: page.getByRole("heading", { name: t, exact: true }) });
      await card("Profil").getByLabel("Nama").fill("Tester");
      await card("Profil").getByRole("button", { name: "Simpan" }).click();
      await toast(page, "Pengaturan disimpan");
      const target = new Date(`${isoDay(2)}T12:00:00Z`).getUTCDay();
      const names = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
      if (target !== 0) { await card("Jadwal & waktu").getByRole("button", { name: names[target] }).click(); await card("Jadwal & waktu").getByRole("button", { name: "Minggu" }).click(); await card("Jadwal & waktu").getByRole("button", { name: "Simpan" }).click(); await card("Jadwal & waktu").getByRole("button", { name: "Simpan" }).and(page.locator(":disabled")).waitFor(); }
      await card("Batas pemakaian default").getByLabel("Hoodie").fill("0");
      await card("Batas pemakaian default").getByRole("button", { name: "Simpan" }).click();
      await card("Batas pemakaian default").getByText("1 sampai 100").waitFor();
      await card("Batas pemakaian default").getByLabel("Hoodie").fill("6");
      await card("Batas pemakaian default").getByRole("button", { name: "Simpan" }).click();
      await card("Batas pemakaian default").getByRole("button", { name: "Simpan" }).and(page.locator(":disabled")).waitFor();
      const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Riwayat pemakaian" }).click()]);
      assert.equal(fs.readFileSync(await csv.path(), "utf8").trim().split("\r\n").length, 46);
      await page.screenshot({ path: `${shots}/settings.png`, fullPage: true });
      await page.getByRole("button", { name: "Gelap" }).click();
      await page.locator("html.dark").waitFor({ state: "attached" });
      await go("/");
      await page.getByRole("heading", { name: /^Selamat .+, Tester$/ }).waitFor();
      await page.getByText(/^(1|2) hari( \d+ jam)? lagi$/).waitFor();
      await page.screenshot({ path: `${shots}/dashboard-dark.png`, fullPage: true });
      await go("/statistics"); await page.screenshot({ path: `${shots}/statistics-dark.png` });
      await go("/settings"); await page.getByRole("button", { name: "Terang" }).click();
      await page.locator("html:not(.dark)").waitFor({ state: "attached" });
      assert.match(await status("Hoodie abu"), /0\/6/);
    });
    await step("notifikasi bisa dibuka dan ditutup", async () => {
      await go("/");
      await page.screenshot({ path: `${shots}/dashboard.png`, fullPage: true });
      await page.getByRole("link", { name: "Isi keranjang" }).click();
      await dialog.getByRole("heading", { name: "Masukkan ke keranjang" }).waitFor();
      await go("/");
      const bell = page.getByRole("button", { name: /^Notifikasi/ });
      const before = Number((await bell.getAttribute("aria-label")).match(/\d+/)[0]);
      assert.ok(before > 0);
      await bell.click();
      await dialog.getByRole("button", { name: /^Tutup pengingat/ }).first().click();
      await page.waitForFunction((n) => document.querySelector('[aria-label^="Notifikasi, "]')?.getAttribute("aria-label").includes(` ${n} `), before - 1);
    });
    await step("ponsel: tidak ada halaman yang melebar, navigasi bawah berfungsi", async () => {
      const m = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const p = await m.newPage();
      track(p, errors);
      const width = async (where) => { const w = await p.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 360, `${where} selebar ${w}px`); };
      for (const r of ["/", "/closet", "/closet/new", "/daily-wear", "/laundry", "/planner", "/calendar", "/calendar?view=week", "/statistics", "/wishlist", "/settings", "/closet/seed-Jeans"]) {
        await p.goto(s.url + r); await p.locator("main h1").first().waitFor(); await width(r);
        await p.screenshot({ path: `${shots}/m${r.replace(/\W+/g, "-")}.png` });
      }
      await p.getByRole("button", { name: "Menu" }).tap();
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${shots}/m-menu.png` });
      await p.getByRole("dialog").getByRole("link", { name: "Outfit Planner" }).tap();
      await p.waitForURL("**/planner");
      await p.getByRole("button", { name: "Ubah rencana besok" }).tap();
      await p.waitForTimeout(300);
      await width("dialog rencana");
      await p.screenshot({ path: `${shots}/m-dialog.png` });
      await m.close();
    });
    await step("reset berlapis mengosongkan data", async () => {
      await go("/settings");
      await page.getByRole("button", { name: "Hapus data…" }).click();
      await dialog.getByRole("button", { name: "Lanjutkan" }).click();
      const final = dialog.getByRole("button", { name: "Hapus semua data" });
      assert.equal(await final.isDisabled(), true);
      await dialog.getByLabel("Kalimat konfirmasi").fill("HAPUS SEMUA DATA");
      await final.click();
      await toast(page, "Semua data dihapus");
      await page.waitForTimeout(1200);
      await go("/closet");
      await page.getByText("Lemari Anda masih kosong").waitFor();
    });
    await step("permintaan tulis dari situs lain ditolak", async () => {
      for (const p of ["/api/import", "/api/photos"]) assert.equal((await fetch(s.url + p, { method: "POST", body: "{}", headers: { Origin: "https://jahat.example" } })).status, 403);
    });
    assert.deepEqual(errors, [], "ada error di konsol browser");
    assert.doesNotMatch(s.log(), /Error|⨯/, "ada error di log server");
  } catch (e) {
    for (const [i, p] of browser.contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: `${shots}/gagal-${i}.png` }).catch(() => {});
    console.error(errors.join("\n"), s.log().slice(-1500));
    throw e;
  } finally { s.stop(); }
}

async function auth(browser) {
  const s = await server(4312, { APP_PASSWORD: "rahasia" });
  try {
    const page = await (await browser.newContext()).newPage();
    page.setDefaultTimeout(8000);
    await step("kata sandi: terkunci, salah ditolak, benar masuk, keluar", async () => {
      assert.equal((await fetch(`${s.url}/api/export?type=json`)).status, 401);
      assert.equal((await fetch(`${s.url}/api/import`, { method: "POST", body: "{}", headers: { Origin: s.url } })).status, 401);
      await page.goto(`${s.url}/closet`);
      await page.waitForURL("**/login");
      await page.getByLabel("Kata sandi").fill("salah");
      await page.getByRole("button", { name: "Masuk" }).click();
      await page.getByText("Kata sandi salah.").waitFor();
      await page.getByLabel("Kata sandi").fill("rahasia");
      await page.getByRole("button", { name: "Masuk" }).click();
      await page.getByRole("heading", { name: /^Selamat / }).waitFor();
      await page.getByRole("button", { name: "Keluar" }).click();
      await page.waitForURL("**/login");
    });
  } finally { s.stop(); }
}

const browser = await chromium.launch();
const results = await Promise.allSettled([main(browser), auth(browser)]);
await browser.close();
const failed = results.filter((r) => r.status === "rejected");
failed.forEach((f) => console.error(f.reason));
console.log(`\n${passed.length} langkah lolos, ${failed.length} alur gagal`);
process.exit(failed.length ? 1 : 0);
