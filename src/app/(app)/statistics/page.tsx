import { ChartNoAxesColumn } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BarList, Columns } from "@/components/charts";
import { ItemPhoto } from "@/components/garment";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/layout";
import { formatDay, formatMonth } from "@/lib/date";
import { decimal, rupiah } from "@/lib/format";
import type { ItemView } from "@/lib/types";
import { getSettings } from "@/server/services/settings";
import { getStats } from "@/server/services/stats";

export const metadata: Metadata = { title: "Statistics" };

const itemLabel = (i: ItemView) => <Link href={`/closet/${i.id}`} className="flex items-center gap-2 hover:underline"><ItemPhoto item={i} className="w-8 shrink-0 rounded" /><span className="line-clamp-2 leading-snug">{i.name}</span></Link>;
const None = ({ children }: { children: ReactNode }) => <p className="text-sm text-ink-2">{children}</p>;

export default function StatisticsPage() {
  const s = getStats();
  const idleDays = getSettings().thresholds.unused_days;
  if (!s.totalWears && !s.washes) {
    return <><PageHeader title="Statistics" /><EmptyState icon={ChartNoAxesColumn} title="Belum ada data untuk dihitung" action={<LinkButton href="/daily-wear">Catat pemakaian</LinkButton>}>Statistik hanya dihitung dari pemakaian dan pencucian yang benar-benar Anda catat.</EmptyState></>;
  }
  const tiles = [
    { label: "Pemakaian bulan ini", value: s.wearsThisMonth, note: `Bulan lalu ${s.wearsLastMonth}` },
    { label: "Total pemakaian", value: s.totalWears, note: "Sejak mulai mencatat" },
    { label: "Proses pencucian", value: s.washes, note: `${s.itemsWashed} pakaian dicuci` },
    { label: "Rata-rata dipakai sebelum dicuci", value: s.avgWearsBeforeWash === null ? "–" : `${decimal(s.avgWearsBeforeWash)} kali`, note: s.avgWearsBeforeWash === null ? "Belum ada cucian selesai" : "Tanpa pakaian sekali pakai" },
  ];
  return (
    <>
      <PageHeader title="Statistics" description="Dihitung dari pemakaian dan pencucian yang tercatat." />
      <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => <div key={t.label} className="rounded-2xl border border-transparent bg-surface p-4 shadow-card"><dt className="text-sm text-ink-2">{t.label}</dt><dd className="mt-1 text-2xl font-semibold tracking-tight">{t.value}</dd><dd className="mt-0.5 text-xs text-ink-2">{t.note}</dd></div>)}
      </dl>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card title="Pemakaian per bulan" description="Enam bulan terakhir"><Columns unit="pemakaian" rows={s.months.map((m) => ({ key: m.month, label: formatMonth(m.month).slice(0, 3), name: formatMonth(m.month), value: m.count }))} /></Card>
        <Card title="Kategori paling sering dipakai"><BarList unit="pemakaian" rows={s.categories.slice(0, 8).map((c) => ({ key: c.label, label: c.label, name: c.label, value: c.count }))} /></Card>
        <Card title="Paling sering dipakai">{s.most.length ? <BarList unit="kali" rows={s.most.map((i) => ({ key: i.id, label: itemLabel(i), name: i.name, value: i.total_wears }))} /> : <None>Pakaian yang pernah dipakai sudah tidak ada di lemari aktif.</None>}</Card>
        <Card title="Paling jarang dipakai" description="Tidak termasuk pakaian dalam dan kaus kaki">{s.least.length ? <BarList unit="kali" rows={s.least.map((i) => ({ key: i.id, label: itemLabel(i), name: i.name, value: i.total_wears }))} /> : <None>Belum ada pakaian.</None>}</Card>
        <Card id="lama-tidak-dipakai" title="Lama tidak dipakai" description={`${idleDays} hari atau lebih. Batas ini bisa diubah di Settings.`}>
          {s.idle.length ? <ul className="divide-y divide-line">{s.idle.slice(0, 15).map(({ item, days }) => <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">{itemLabel(item)}<span className="text-right text-xs text-ink-2">{item.last_worn ? `${days} hari, terakhir ${formatDay(item.last_worn)}` : `Belum pernah, ${days} hari di lemari`}</span></li>)}</ul> : <None>Tidak ada. Semua pakaian masih berputar.</None>}
        </Card>
        <Card title="Estimasi umur pakaian" description="Muncul setelah minimal 5 pemakaian selama 30 hari. Sisa umur dihitung dari perkiraan total umur pakai yang Anda isi di data pakaian.">
          {s.lifespans.length ? (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-2"><th className="py-2 pr-3 font-medium">Pakaian</th><th className="px-3 text-right font-medium">Per bulan</th><th className="px-3 text-right font-medium">Biaya/pakai</th><th className="pl-3 text-right font-medium">Sisa umur</th></tr></thead>
              <tbody className="divide-y divide-line">{s.lifespans.map((l) => <tr key={l.item.id}><td className="py-2 pr-3">{itemLabel(l.item)}</td><td className="px-3 text-right tabular-nums">{decimal(l.perMonth)}×</td><td className="px-3 text-right tabular-nums">{l.costPerWear === null ? "–" : rupiah(l.costPerWear)}</td><td className="pl-3 text-right whitespace-nowrap">{l.remainingMonths === null ? <Link href={`/closet/${l.item.id}/edit`} className="underline underline-offset-4">Isi perkiraan</Link> : l.remainingMonths >= 24 ? `± ${decimal(l.remainingMonths / 12)} tahun` : `± ${Math.round(l.remainingMonths)} bulan`}</td></tr>)}</tbody>
            </table></div>
          ) : <None>Data belum mencukupi.</None>}
        </Card>
      </div>
    </>
  );
}
