# My Wardrobe

Aplikasi pribadi untuk mengelola lemari, pemakaian harian, dan cucian mingguan.
Next.js (App Router), TypeScript, Tailwind CSS, dan SQLite.

## Menjalankan

Butuh Node.js 22 atau lebih baru.

```bash
npm install
npm run build
npm start
```

Buka http://localhost:3000. Untuk pengembangan: `npm run dev`.

**Dari ponsel di Wi-Fi yang sama:** isi `APP_PASSWORD` di `.env.local`, jalankan `npm run start:lan`,
lalu buka `http://<alamat-IP-komputer>:3000`. Lewat http biasa, notifikasi browser tidak tersedia
(browser mensyaratkan HTTPS atau localhost).

## Pengaturan opsional (`.env.local`)

| Variabel | Fungsi |
| --- | --- |
| `APP_PASSWORD` | Jika diisi, aplikasi meminta kata sandi. Isi bila bisa diakses dari luar komputer sendiri. |
| `DATA_DIR` | Folder database. Default `./data`. |

## Data

Semua data, termasuk foto, ada di `data/wardrobe.db`. Sebelum impor atau reset, salinan otomatis
disimpan di `data/backups/` (5 terakhir). Backup rutin: Settings > Backup & ekspor.

SQLite butuh disk yang tetap ada. Aplikasi cocok di komputer sendiri, NAS, atau VPS;
**tidak** cocok di Vercel atau hosting serverless lain, karena datanya akan hilang.

## Struktur

```
src/lib/                aturan murni: kategori, tanggal, jadwal, validasi, rekomendasi outfit
src/server/schema.ts    tabel dan migrasi
src/server/mutate.ts    transaksi + undo (trigger SQLite mencatat kebalikan tiap perubahan)
src/server/services/    business logic per fitur
src/app/actions.ts      server actions yang dipanggil UI
src/app/(app)/          halaman
src/components/         komponen bersama
```

## Aturan yang perlu diketahui

- **Bersih vs Tersimpan.** Pakaian yang "masih layak" menjadi *Tersimpan* dengan hitungan pemakaian tetap.
  *Bersih* hanya setelah dicuci atau dikonfirmasi sendiri.
- **Kaus kaki dan pakaian dalam** selalu sekali pakai; batasnya tidak bisa diubah.
- **Tahap cuci** hanya diubah lewat halaman Laundry, supaya riwayatnya konsisten.
- **Undo** membatalkan tindakan terakhir secara berurutan, sampai 20 langkah dalam 24 jam.
  Pengaturan, impor, dan reset tidak bisa di-undo.
- **Notifikasi browser** hanya muncul selama aplikasi terbuka. Web Push tidak dipasang.
- **Hapus** mempertahankan riwayat untuk statistik; **Arsipkan** juga menyimpan datanya.

## Pengujian

```bash
npm test          # business logic
npm run lint
npm run test:e2e  # browser; butuh build dan Playwright
```
