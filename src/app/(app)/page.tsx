import { ArrowRight, Dices, Plus, Shirt, ShoppingBasket, SunMedium, WashingMachine, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { OutfitStrip } from "@/components/items";
import { AlertList } from "@/components/shell";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/layout";
import type { Status } from "@/lib/constants";
import { formatDay, timeIn } from "@/lib/date";
import { cn } from "@/lib/format";
import { visibleAlerts } from "@/server/services/alerts";
import { listItems } from "@/server/services/items";
import { schedule } from "@/server/services/laundry";
import { planOn } from "@/server/services/plans";
import { getSettings, today } from "@/server/services/settings";
import { outfitOn } from "@/server/services/wear";

const SEGMENTS: { label: string; statuses: Status[]; href: string; fill: string }[] = [
  { label: "Siap dipakai", statuses: ["CLEAN", "STORED"], href: "/closet?status=READY", fill: "#6f9474" },
  { label: "Sedang dipakai", statuses: ["WORN"], href: "/daily-wear", fill: "#858a85" },
  { label: "Diangin-anginkan", statuses: ["AIRING"], href: "/daily-wear", fill: "#8fb0bf" },
  { label: "Keranjang", statuses: ["LAUNDRY"], href: "/laundry", fill: "#bf7f5f" },
  { label: "Dicuci, dijemur, disetrika", statuses: ["WASHING", "DRYING", "IRONING"], href: "/laundry", fill: "#d9b769" },
];
const ACTIONS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/daily-wear?pick=1", label: "Catat pemakaian", icon: SunMedium },
  { href: "/closet/new", label: "Tambah pakaian", icon: Plus },
  { href: "/laundry?open=add", label: "Isi keranjang", icon: ShoppingBasket },
  { href: "/planner", label: "Rekomendasi outfit", icon: Dices },
  { href: "/laundry?open=start", label: "Mulai mencuci", icon: WashingMachine },
];

function greeting(tz: string) {
  const hour = Number(timeIn(tz).slice(0, 2));
  return `Selamat ${hour < 4 ? "malam" : hour < 11 ? "pagi" : hour < 15 ? "siang" : hour < 18 ? "sore" : "malam"}`;
}

export default function DashboardPage() {
  const now = today();
  const s = getSettings();
  const items = listItems();
  const outfit = outfitOn(now);
  const plan = planOn(now);
  const next = schedule();
  const segments = SEGMENTS.map((g) => ({ ...g, count: items.filter((i) => g.statuses.includes(i.status)).length }));
  const inBasket = segments[3].count;

  return (
    <>
      <PageHeader title={`${greeting(s.timezone)}${s.user_name ? `, ${s.user_name}` : ""}`} description={formatDay(now, "long")} />
      {items.length === 0 ? (
        <EmptyState icon={Shirt} title="Mulai dengan mengisi lemari" action={<LinkButton href="/closet/new"><Plus /> Tambah pakaian pertama</LinkButton>}>Setelah ada pakaian, halaman ini menampilkan apa yang siap dipakai, apa yang perlu dicuci, dan kapan.</EmptyState>
      ) : (
        <>
          <nav aria-label="Aksi cepat" className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {ACTIONS.map(({ href, label, icon: Icon }, n) => <LinkButton key={label} href={href} variant={n === 0 ? "primary" : "secondary"} className="shrink-0 px-4"><Icon aria-hidden /> {label}</LinkButton>)}
          </nav>
          <div className="mb-4 grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <p className="text-sm text-ink-2">Siap dipakai</p>
              <p className="mt-1 flex items-baseline gap-2"><span className="text-6xl font-semibold tracking-tighter tabular-nums">{segments[0].count}</span><span className="text-ink-2">dari {items.length} pakaian</span></p>
              <div className="mt-6 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>{segments.filter((g) => g.count).map((g) => <span key={g.label} style={{ flexGrow: g.count, background: g.fill }} />)}</div>
              <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                {segments.slice(1).map((g) => (
                  <li key={g.label}><Link href={g.href} className="group flex min-h-11 items-start gap-2 py-1.5"><span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: g.fill }} /><span className="min-w-0"><span className="block text-lg leading-tight font-semibold tabular-nums">{g.count}</span><span className="block text-xs text-ink-2 group-hover:underline">{g.label}</span></span></Link></li>
                ))}
              </ul>
            </Card>
            <Card className={cn("flex flex-col", next.due && "border-danger")}>
              <p className="text-sm text-ink-2">{next.due ? "Jadwal mencuci" : "Mencuci berikutnya"}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">{next.due ? "Sudah tiba" : <Countdown at={next.nextAt} />}</p>
              <p className="mt-1 text-sm text-ink-2">{formatDay(next.nextDay, "short")}, {s.laundry_time.replace(":", ".")}</p>
              <p className="mt-5 mb-5 text-sm"><span className="font-semibold tabular-nums">{inBasket} pakaian</span> di keranjang</p>
              <LinkButton href="/laundry" variant={next.due ? "primary" : "secondary"} size="sm" className="mt-auto self-start">{next.due ? "Mulai mencuci" : "Buka Laundry"} <ArrowRight /></LinkButton>
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <Card title="Outfit hari ini" description={outfit ? `${outfit.items.length} pakaian dipakai` : undefined} action={outfit && <LinkButton href="/daily-wear" variant="secondary" size="sm">Buka</LinkButton>}>
              {outfit ? <OutfitStrip items={outfit.items} /> : plan ? <><p className="mb-3 text-sm text-ink-2">Direncanakan{plan.name && `: ${plan.name}`}. Belum dikonfirmasi dipakai.</p><OutfitStrip items={plan.items} /><LinkButton href="/daily-wear" size="sm" className="mt-4">Konfirmasi di Daily Wear</LinkButton></>
                : <EmptyState compact icon={SunMedium} title="Belum dicatat" action={<LinkButton href="/daily-wear?pick=1" size="sm" variant="secondary">Pilih outfit</LinkButton>} />}
            </Card>
            <Card title="Perlu perhatian"><AlertList alerts={visibleAlerts()} /></Card>
          </div>
        </>
      )}
    </>
  );
}
