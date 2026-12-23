"use client";

import { CalendarCheck, ChevronLeft, ChevronRight, ShoppingBasket, Sparkles, WashingMachine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ItemPhoto } from "@/components/garment";
import { OutfitStrip } from "@/components/items";
import { buttonClass, LinkButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/field";
import { Card, PageHeader } from "@/components/ui/layout";
import { STAGE_LABEL, type Stage } from "@/lib/constants";
import { addDays, addMonths, formatDay, formatMonth } from "@/lib/date";
import { cn } from "@/lib/format";
import type { CalendarDay } from "@/server/services/calendar";

type View = "month" | "week";
const url = (view: View, date: string) => `/calendar?view=${view}&date=${date}`;
const LEGEND = [
  { icon: Sparkles, label: "Direncanakan" },
  { icon: ShoppingBasket, label: "Masuk keranjang" },
  { icon: WashingMachine, label: "Dicuci" },
  { icon: CalendarCheck, label: "Jadwal mencuci" },
];

export function CalendarView({ days, date, view, today }: { days: CalendarDay[]; date: string; view: View; today: string }) {
  const router = useRouter();
  const selected = days.find((d) => d.date === date)!;
  const step = (n: number) => (view === "week" ? addDays(date, n * 7) : `${addMonths(date.slice(0, 7), n)}-01`);
  const title = view === "month" ? formatMonth(date.slice(0, 7)) : `${formatDay(days[0].date)} – ${formatDay(days[6].date)}`;

  return (
    <>
      <PageHeader title="Calendar" actions={<><LinkButton variant="secondary" href={url(view, today)}>Hari ini</LinkButton><Segmented label="Tampilan kalender" value={view} onChange={(v) => router.push(url(v, date))} options={[{ id: "month", label: "Bulan" }, { id: "week", label: "Minggu" }]} /></>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem] lg:items-start">
        <Card className="p-2 sm:p-4">
          <div className="mb-2 flex items-center justify-between">
            <Link href={url(view, step(-1))} className={buttonClass({ variant: "ghost", size: "icon" })} aria-label="Sebelumnya"><ChevronLeft /></Link>
            <h2 className="font-semibold">{title}</h2>
            <Link href={url(view, step(1))} className={buttonClass({ variant: "ghost", size: "icon" })} aria-label="Berikutnya"><ChevronRight /></Link>
          </div>
          <div className="grid grid-cols-7 text-center text-xs text-ink-2" aria-hidden>{["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => <span key={d} className="py-1.5">{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const pics = (d.outfit?.items ?? (d.date >= today ? d.plan?.items : undefined) ?? []).slice(0, view === "week" ? 6 : 2);
              const marks = [d.plan && !d.plan.used_at && 0, d.basket.length > 0 && 1, d.washes.length > 0 && 2, d.laundryDay && 3].filter((x): x is number => typeof x === "number");
              const info = [d.outfit && `${d.outfit.items.length} pakaian dipakai`, ...marks.map((m) => LEGEND[m].label)].filter(Boolean).join(", ");
              return (
                <Link key={d.date} href={url(view, d.date)} scroll={false} aria-current={d.date === today ? "date" : undefined} aria-label={`${formatDay(d.date, "long")}${info ? `: ${info}` : ""}`}
                  className={cn("flex min-w-0 flex-col gap-1 rounded-lg border p-1 transition-colors sm:p-1.5", view === "week" ? "min-h-56" : "min-h-20 sm:min-h-24", d.date === date ? "border-accent bg-accent-soft" : "border-transparent hover:bg-muted", view === "month" && d.date.slice(0, 7) !== date.slice(0, 7) && "opacity-45")}>
                  <span className={cn("flex size-6 items-center justify-center rounded-full text-xs tabular-nums", d.date === today && "bg-ink font-semibold text-bg")}>{Number(d.date.slice(8))}</span>
                  <span className={cn("grid gap-0.5", view === "month" ? "grid-cols-2" : "sm:grid-cols-2")}>{pics.map((i, n) => <ItemPhoto key={n} item={i} className={cn("rounded", !d.outfit && "opacity-50")} />)}</span>
                  <span className="mt-auto flex flex-wrap gap-0.5 text-ink-2">{marks.map((m) => { const Icon = LEGEND[m].icon; return <Icon key={m} className="size-3.5" aria-hidden />; })}</span>
                </Link>
              );
            })}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-ink-2">{LEGEND.map(({ icon: Icon, label }) => <li key={label} className="flex items-center gap-1.5"><Icon className="size-3.5" aria-hidden /> {label}</li>)}</ul>
        </Card>
        <DayDetail d={selected} today={today} />
      </div>
    </>
  );
}

function DayDetail({ d, today }: { d: CalendarDay; today: string }) {
  const block = (title: string, body: ReactNode) => <section><h3 className="mb-2 text-sm font-medium text-ink-2">{title}</h3>{body}</section>;
  const empty = !d.outfit && !d.plan && !d.basket.length && !d.washes.length && !d.laundryDay;
  return (
    <Card title={formatDay(d.date, "long")}>
      <div className="grid gap-5">
        {d.outfit && block("Dipakai", <><OutfitStrip items={d.outfit.items} />{d.outfit.notes && <p className="mt-2 text-sm">{d.outfit.notes}</p>}</>)}
        {d.plan && block(d.plan.used_at ? "Direncanakan dan sudah dipakai" : "Direncanakan", <>{d.plan.name && <p className="mb-2 text-sm font-medium">{d.plan.name}</p>}<OutfitStrip items={d.plan.items.map((i) => ({ ...i, available: d.date < today || d.plan!.used_at ? undefined : i.available }))} /></>)}
        {d.basket.length > 0 && block("Masuk keranjang", <ul className="space-y-1 text-sm">{d.basket.map((b, i) => <li key={i}>{b.item_name} <span className="text-ink-2">({b.reason.toLowerCase()})</span></li>)}</ul>)}
        {d.washes.map((w) => <div key={w.batch_id}>{block(`Dicuci: ${w.items.length} pakaian (${STAGE_LABEL[w.stage as Stage].toLowerCase()})`, <p className="text-sm">{w.items.join(", ")}</p>)}</div>)}
        {d.laundryDay && <p className="flex items-center gap-2 text-sm"><CalendarCheck className="size-4 text-ink-2" aria-hidden /> Jadwal mencuci</p>}
        {empty && <p className="text-sm text-ink-2">Tidak ada catatan pada tanggal ini.</p>}
        {d.date <= today ? <LinkButton variant="secondary" size="sm" href={`/daily-wear?date=${d.date}`}>Buka di Daily Wear</LinkButton> : <LinkButton variant="secondary" size="sm" href="/planner">Buka Outfit Planner</LinkButton>}
      </div>
    </Card>
  );
}
