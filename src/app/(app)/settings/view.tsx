"use client";

import { Download, FileUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { resetData, saveSettings } from "@/app/actions";
import { DayPicker } from "@/components/day-picker";
import { useAction } from "@/components/hooks";
import { PhotoUpload } from "@/components/photo-upload";
import { useNotificationSupport } from "@/components/shell";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Segmented, Select, Toggle } from "@/components/ui/field";
import { Card, PageHeader } from "@/components/ui/layout";
import { LIMIT_KEYS, RESET_PHRASE, TIMEZONES } from "@/lib/constants";
import { formatDateTime } from "@/lib/date";
import type { NotificationPrefs, Settings, Thresholds } from "@/lib/types";
import { fieldErrors, settingsSchema, type SettingsPatch } from "@/lib/validation";

const NOTIFY: { key: keyof NotificationPrefs; label: string; description: string }[] = [
  { key: "laundry", label: "Waktunya mencuci", description: "Pada jadwal, dan malam sebelumnya" },
  { key: "basket", label: "Keranjang cucian", description: "Penuh, atau pakaian terlalu lama di dalamnya" },
  { key: "limit", label: "Batas pemakaian", description: "Mencapai batas, atau lama belum dicuci" },
  { key: "airing", label: "Setelah dipakai", description: "Terlalu lama belum diputuskan atau diangin-anginkan" },
  { key: "drying", label: "Proses cuci", description: "Belum dijemur, terlalu lama dijemur, belum disetrika" },
  { key: "plan", label: "Rencana outfit", description: "Outfit besok belum ada, atau pakaiannya tidak siap" },
  { key: "repair", label: "Perlu diperbaiki", description: "Pakaian dengan perbaikan yang belum selesai" },
  { key: "unused", label: "Lama tidak dipakai", description: "Pakaian yang terlupakan di lemari" },
  { key: "backup", label: "Backup", description: "Sudah lama tidak membuat backup" },
];
const THRESHOLDS: { key: keyof Thresholds; label: string; unit: string }[] = [
  { key: "basket_capacity", label: "Kapasitas keranjang", unit: "pakaian" },
  { key: "basket_days", label: "Terlalu lama di keranjang", unit: "hari" },
  { key: "worn_days", label: "Belum diputuskan setelah dipakai", unit: "hari" },
  { key: "airing_days", label: "Terlalu lama diangin-anginkan", unit: "hari" },
  { key: "washing_hours", label: "Selesai dicuci, belum dijemur", unit: "jam" },
  { key: "drying_hours", label: "Perkiraan kering", unit: "jam" },
  { key: "drying_long_hours", label: "Terlalu lama dijemur", unit: "jam" },
  { key: "ironing_hours", label: "Setrika belum selesai", unit: "jam" },
  { key: "unwashed_days", label: "Dipakai tapi lama belum dicuci", unit: "hari" },
  { key: "unused_days", label: "Lama tidak dipakai", unit: "hari" },
  { key: "backup_days", label: "Pengingat backup", unit: "hari" },
];

/** Kartu formulir yang hanya menyimpan bagiannya sendiri. */
function Section({ title, description, patch, dirty, children }: { title: string; description?: string; patch: SettingsPatch; dirty: boolean; children: (errors: Record<string, string>) => ReactNode }) {
  const { run, pending } = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <Card title={title} description={description}>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        const p = settingsSchema.partial().safeParse(patch);
        setErrors(p.success ? {} : fieldErrors(p.error));
        if (p.success) void run(() => saveSettings(patch));
      }}>
        {children(errors)}
        <div className="mt-5 flex justify-end"><Button type="submit" loading={pending} disabled={!dirty}>Simpan</Button></div>
      </form>
    </Card>
  );
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const numbers = <K extends string>(r: Record<K, string>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === "" ? NaN : Number(v)])) as Record<K, number>;
const strings = <K extends string>(r: Record<K, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)])) as Record<K, string>;

export function SettingsView({ s }: { s: Settings }) {
  const { run, pending } = useAction();
  const [profile, setProfile] = useState({ user_name: s.user_name, photo_id: s.photo_id });
  const [time, setTime] = useState({ timezone: s.timezone, laundry_days: s.laundry_days, laundry_time: s.laundry_time, reminder_time: s.reminder_time });
  const [limits, setLimits] = useState(strings(s.default_limits));
  const [notifications, setNotifications] = useState(s.notifications);
  const [thresholds, setThresholds] = useState(strings(s.thresholds));
  const sorted = { ...time, laundry_days: [...time.laundry_days].sort() };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="grid min-w-0 gap-4">
          <Section title="Profil" patch={profile} dirty={!same(profile, { user_name: s.user_name, photo_id: s.photo_id })}>
            {(e) => (
              <div className="flex flex-wrap items-start gap-5">
                <PhotoUpload round label="Foto profil" value={profile.photo_id} onChange={(photo_id) => setProfile({ ...profile, photo_id })} />
                <Field label="Nama" error={e.user_name} className="flex-1 basis-48">{(p) => <Input {...p} maxLength={60} autoComplete="given-name" value={profile.user_name} onChange={(x) => setProfile({ ...profile, user_name: x.target.value })} />}</Field>
              </div>
            )}
          </Section>
          <Card title="Tampilan">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium">Tema</span>
              <Segmented label="Tema" value={s.theme} onChange={(theme) => run(() => saveSettings({ theme }), { quiet: true })} options={[{ id: "light", label: "Terang" }, { id: "dark", label: "Gelap" }]} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-4 text-sm"><span className="font-medium">Mata uang</span><span className="text-ink-2">Rupiah (Rp)</span></div>
          </Card>
          <Section title="Jadwal & waktu" patch={sorted} dirty={!same(sorted, { timezone: s.timezone, laundry_days: s.laundry_days, laundry_time: s.laundry_time, reminder_time: s.reminder_time })}>
            {(e) => (
              <div className="grid gap-4">
                <DayPicker days={time.laundry_days} onChange={(laundry_days) => setTime({ ...time, laundry_days })} />
                <div className="grid gap-4 min-[420px]:grid-cols-2">
                  <Field label="Jam mencuci" error={e.laundry_time}>{(p) => <Input {...p} type="time" value={time.laundry_time} onChange={(x) => setTime({ ...time, laundry_time: x.target.value })} />}</Field>
                  <Field label="Jam pengingat" error={e.reminder_time} hint="Untuk outfit besok dan jadwal cuci besok">{(p) => <Input {...p} type="time" value={time.reminder_time} onChange={(x) => setTime({ ...time, reminder_time: x.target.value })} />}</Field>
                </div>
                <Field label="Zona waktu" error={e.timezone}>{(p) => <Select {...p} value={time.timezone} onChange={(x) => setTime({ ...time, timezone: x.target.value })} options={TIMEZONES} />}</Field>
              </div>
            )}
          </Section>
          <Section title="Batas pemakaian default" description="Berapa kali dipakai sebelum disarankan dicuci. Batas khusus per pakaian tidak terpengaruh." patch={{ default_limits: numbers(limits) }} dirty={!same(limits, strings(s.default_limits))}>
            {(e) => (
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                {LIMIT_KEYS.map((k) => <Field key={k.key} label={k.label} error={e[`default_limits.${k.key}`] && "1 sampai 100"} hint={k.locked ? "Selalu sekali pakai" : undefined}>{(p) => <Input {...p} type="number" inputMode="numeric" min={1} max={100} disabled={k.locked} value={limits[k.key]} onChange={(x) => setLimits({ ...limits, [k.key]: x.target.value })} />}</Field>)}
              </div>
            )}
          </Section>
        </div>
        <div className="grid min-w-0 gap-4">
          <Section title="Pengingat" patch={{ notifications }} dirty={!same(notifications, s.notifications)}>
            {() => <div className="divide-y divide-line">{NOTIFY.map((n) => <Toggle key={n.key} label={n.label} description={n.description} checked={notifications[n.key]} onChange={(v) => setNotifications({ ...notifications, [n.key]: v })} />)}</div>}
          </Section>
          <BrowserNotifications enabled={s.browser_notifications} />
          <Section title="Ambang pengingat" patch={{ thresholds: numbers(thresholds) }} dirty={!same(thresholds, strings(s.thresholds))}>
            {(e) => (
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                {THRESHOLDS.map((t) => <Field key={t.key} label={`${t.label} (${t.unit})`} error={e[`thresholds.${t.key}`]}>{(p) => <Input {...p} type="number" inputMode="numeric" min={1} value={thresholds[t.key]} onChange={(x) => setThresholds({ ...thresholds, [t.key]: x.target.value })} />}</Field>)}
              </div>
            )}
          </Section>
          <Backup s={s} />
          <Card title="Hapus semua data" description="Mengosongkan lemari, riwayat, wishlist, foto, dan pengaturan." action={<ResetButton pending={pending} />} className="border-danger/40" />
        </div>
      </div>
    </>
  );
}

function BrowserNotifications({ enabled }: { enabled: boolean }) {
  const { run, pending } = useAction();
  const support = useNotificationSupport();
  const [asked, setAsked] = useState<NotificationPermission | null>(null);
  const permission = asked ?? support;
  const toggle = async (on: boolean) => {
    if (on) {
      const p = await Notification.requestPermission();
      setAsked(p);
      if (p !== "granted") return void toast.error("Izin notifikasi tidak diberikan oleh browser.");
    }
    void run(() => saveSettings({ browser_notifications: on }));
  };
  const note = permission === "unsupported" ? "Tidak didukung di sini. Browser mensyaratkan alamat localhost atau HTTPS."
    : permission === "denied" ? "Diblokir. Izinkan notifikasi untuk alamat ini di pengaturan browser."
    : "Hanya muncul selama aplikasi terbuka di browser, termasuk di tab lain. Tidak ada notifikasi saat browser ditutup.";
  return <Card title="Notifikasi browser"><Toggle label="Tampilkan notifikasi perangkat" description={note} checked={enabled && permission === "granted"} disabled={pending || permission === "unsupported" || permission === "denied"} onChange={(v) => void toggle(v)} /></Card>;
}

function Backup({ s }: { s: Settings }) {
  const router = useRouter();
  const [photos, setPhotos] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => setTimeout(() => router.refresh(), 1500);
  const restore = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/import", { method: "POST", body: file });
      const j = (await r.json()) as { error?: string; items: number; wears: number };
      if (!r.ok) throw new Error(j.error);
      toast.success(`Backup dipulihkan: ${j.items} pakaian, ${j.wears} pemakaian`);
      setFile(null);
      // Muat ulang penuh agar formulir di halaman ini memakai pengaturan yang baru.
      setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      toast.error(e instanceof TypeError ? "Backup gagal dikirim. Periksa koneksi." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const csv = [["wear", "Riwayat pemakaian"], ["laundry", "Riwayat cucian"], ["closet", "Daftar pakaian"]];
  return (
    <Card id="backup" title="Backup & ekspor" description={s.last_backup_at ? `Backup terakhir ${formatDateTime(s.last_backup_at, s.timezone)}` : "Belum pernah membuat backup"}>
      <Toggle label="Sertakan foto" description="Berkas lebih besar, tetapi foto ikut pulih" checked={photos} onChange={setPhotos} />
      <div className="mt-2 flex flex-wrap gap-2">
        <a className={buttonClass({})} href={`/api/export?type=json&photos=${photos ? 1 : 0}`} download onClick={refresh}><Download /> Unduh backup JSON</a>
        <label className={buttonClass({ variant: "secondary", className: "has-focus-visible:outline-2 has-focus-visible:outline-accent" })}><FileUp /> Pulihkan dari JSON<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} /></label>
      </div>
      <p className="mt-5 mb-2 text-sm font-medium">Ekspor CSV untuk spreadsheet</p>
      <div className="flex flex-wrap gap-2">{csv.map(([k, l]) => <a key={k} className={buttonClass({ variant: "secondary", size: "sm" })} href={`/api/export?type=${k}`} download>{l}</a>)}</div>
      <Dialog open={file !== null} onClose={() => setFile(null)} title="Ganti semua data dengan backup ini?" description={<>Isi lemari dan riwayat saat ini diganti dengan isi <strong>{file?.name}</strong>. Salinan data sekarang disimpan di server, di folder data/backups.</>}
        footer={<><Button variant="secondary" onClick={() => setFile(null)}>Batal</Button><Button variant="danger" loading={busy} onClick={() => void restore()}>Ganti data</Button></>} />
    </Card>
  );
}

function ResetButton({ pending }: { pending: boolean }) {
  const { run, pending: busy } = useAction();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [text, setText] = useState("");
  const close = () => { setStep(0); setText(""); };
  return (
    <>
      <Button variant="dangerGhost" disabled={pending} onClick={() => setStep(1)}>Hapus data…</Button>
      <Dialog open={step === 1} onClose={close} title="Hapus semua data?" description="Tindakan ini tidak bisa diurungkan dari dalam aplikasi. Sebaiknya unduh backup dulu."
        footer={<><a className={buttonClass({ variant: "secondary" })} href="/api/export?type=json&photos=1" download>Unduh backup</a><Button variant="danger" onClick={() => setStep(2)}>Lanjutkan</Button></>} />
      <Dialog open={step === 2} onClose={close} title="Konfirmasi terakhir" description={`Ketik ${RESET_PHRASE} untuk menghapus semuanya.`}
        footer={<><Button variant="secondary" onClick={close}>Batal</Button><Button variant="danger" disabled={text !== RESET_PHRASE} loading={busy} onClick={() => run(() => resetData(text), { onSuccess: () => setTimeout(() => window.location.reload(), 900) })}>Hapus semua data</Button></>}>
        <Field label="Kalimat konfirmasi">{(p) => <Input {...p} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      </Dialog>
    </>
  );
}
