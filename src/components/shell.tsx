"use client";

import { Bell, CalendarDays, ChartNoAxesColumn, CheckCheck, Heart, Home, Info, LogOut, Menu, Settings as Cog, Shirt, Sparkles, SunMedium, TriangleAlert, Undo2, WashingMachine, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Toaster } from "sonner";
import { dismissAlerts, logout } from "@/app/actions";
import { cn, photoUrl } from "@/lib/format";
import type { Alert } from "@/lib/types";
import { runUndo, useAction } from "./hooks";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { EmptyState } from "./ui/layout";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/closet", label: "My Closet", icon: Shirt },
  { href: "/daily-wear", label: "Daily Wear", icon: SunMedium },
  { href: "/laundry", label: "Laundry", icon: WashingMachine },
  { href: "/planner", label: "Outfit Planner", icon: Sparkles },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/statistics", label: "Statistics", icon: ChartNoAxesColumn },
  { href: "/wishlist", label: "Wishlist", icon: Heart },
  { href: "/settings", label: "Settings", icon: Cog },
];
const PRIMARY = NAV.slice(0, 4);

type Props = {
  children: ReactNode;
  alerts: Alert[];
  undo: { id: number; label: string } | null;
  userName: string;
  photoId: string | null;
  theme: "light" | "dark";
  browserNotifications: boolean;
  canLogout: boolean;
};

export function Shell({ children, alerts: initial, undo, userName, photoId, theme, browserNotifications, canLogout }: Props) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
  const alerts = useLiveAlerts(initial, browserNotifications);
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);

  const link = ({ href, label, icon: Icon }: (typeof NAV)[number]) => (
    <Link key={href} href={href} onClick={() => setMenu(false)} aria-current={active(href) ? "page" : undefined}
      className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors", active(href) ? "bg-accent-soft font-semibold text-ink" : "text-ink-2 hover:bg-muted hover:text-ink")}>
      <Icon className="size-[1.15rem]" strokeWidth={1.75} aria-hidden />
      {label}
    </Link>
  );
  const profile = (
    <div className="flex items-center gap-3 px-3">
      <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-sm font-semibold">
        {photoId ? <img src={photoUrl(photoId)} alt="" className="size-full object-cover" /> : (userName || "M").charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{userName || "Lemari saya"}</span>
      {canLogout && <form action={logout}><Button type="submit" variant="ghost" size="icon" aria-label="Keluar"><LogOut /></Button></form>}
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-60">
      <a href="#main" className="sr-only z-50 rounded-lg bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Lewati ke konten</a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-surface px-3 py-5 lg:flex">
        <Link href="/" className="mb-6 px-3 text-lg font-semibold tracking-tight">My Wardrobe</Link>
        <nav aria-label="Menu utama" className="flex-1 space-y-0.5 overflow-y-auto">{NAV.map(link)}</nav>
        {profile}
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-6 lg:h-16 lg:px-8">
        <Link href="/" className="font-semibold tracking-tight lg:hidden">My Wardrobe</Link>
        <div className="flex-1" />
        {undo && (
          <Button variant="ghost" size="md" className="px-3" title={`Urungkan: ${undo.label}`} aria-label={`Urungkan: ${undo.label}`} onClick={() => void runUndo(undo.id)}>
            <Undo2 /> <span className="hidden max-w-60 truncate sm:inline">Urungkan: {undo.label}</span>
          </Button>
        )}
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifikasi, ${alerts.length} aktif`} onClick={() => setBell(true)}>
          <Bell />
          {alerts.length > 0 && <span className="absolute top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-danger px-1 text-[0.6875rem] font-semibold text-surface">{alerts.length}</span>}
        </Button>
      </header>

      <main id="main" className="overflow-x-clip mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">{children}</main>

      <nav aria-label="Navigasi cepat" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {PRIMARY.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem]", active(href) ? "font-semibold text-accent" : "text-ink-2")}>
            <Icon className="size-5" strokeWidth={1.75} aria-hidden /> {label.replace("My ", "")}
          </Link>
        ))}
        <button type="button" onClick={() => setMenu(true)} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem]", !PRIMARY.some((n) => active(n.href)) ? "font-semibold text-accent" : "text-ink-2")}>
          <Menu className="size-5" strokeWidth={1.75} aria-hidden /> Menu
        </button>
      </nav>

      <Dialog open={menu} onClose={() => setMenu(false)} title="Menu">
        <nav aria-label="Semua menu" className="mb-4 grid gap-1 min-[400px]:grid-cols-2">{NAV.map(link)}</nav>
        {profile}
      </Dialog>
      <Dialog open={bell} onClose={() => setBell(false)} title="Notifikasi" description="Dihitung dari keadaan lemari saat ini. Akan hilang sendiri setelah ditindaklanjuti.">
        <AlertList alerts={alerts} onNavigate={() => setBell(false)} />
      </Dialog>
      <Toaster theme={theme} position="top-center" closeButton toastOptions={{ duration: 6000 }} />
    </div>
  );
}

export function AlertList({ alerts, onNavigate }: { alerts: Alert[]; onNavigate?: () => void }) {
  const { run, pending } = useAction();
  if (alerts.length === 0) return <EmptyState compact icon={CheckCheck} title="Semua beres">Tidak ada yang perlu ditindaklanjuti sekarang.</EmptyState>;
  return (
    <ul className="divide-y divide-line">
      {alerts.map((a) => {
        const Icon = a.level === "info" ? Info : TriangleAlert;
        return (
          <li key={a.key} className="flex items-start gap-1">
            <Link href={a.href} onClick={onNavigate} className="group flex min-w-0 flex-1 gap-3 py-3">
              <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", { urgent: "tone-danger", warn: "bg-warn-soft text-warn", info: "tone-neutral" }[a.level])}><Icon className="size-4" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-sm font-medium group-hover:underline">{a.title}</span>
                <span className="block text-sm text-ink-2">{a.body}</span>
              </span>
            </Link>
            <Button variant="ghost" size="icon" className="mt-1" disabled={pending} aria-label={`Tutup pengingat: ${a.title}`} onClick={() => run(() => dismissAlerts([a.key]), { quiet: true })}><X /></Button>
          </li>
        );
      })}
    </ul>
  );
}

const SEEN = "wardrobe:notified";
const noop = () => () => {};
export const notificationSupport = () => (!("Notification" in window) || !("serviceWorker" in navigator) || !window.isSecureContext ? "unsupported" : Notification.permission);
export const useNotificationSupport = () => useSyncExternalStore(noop, notificationSupport, () => "default" as const);

/**
 * Memeriksa pengingat tiap menit selama aplikasi terbuka, dan menampilkan
 * notifikasi browser untuk yang baru. Tidak bekerja saat browser ditutup:
 * itu butuh layanan Web Push yang tidak dipasang di sini.
 */
function useLiveAlerts(initial: Alert[], browser: boolean): Alert[] {
  const [polled, setPolled] = useState<{ base: Alert[]; alerts: Alert[] } | null>(null);
  // Data dari server (setelah navigasi/tindakan) selalu lebih baru daripada hasil polling sebelumnya.
  const alerts = polled && polled.base === initial ? polled.alerts : initial;

  useEffect(() => {
    const poll = async () => {
      if (!navigator.onLine) return;
      const r = await fetch("/api/notifications").catch(() => null);
      if (r?.ok) setPolled({ base: initial, alerts: ((await r.json()) as { alerts: Alert[] }).alerts });
    };
    const t = setInterval(poll, 60000);
    return () => clearInterval(t);
  }, [initial]);

  useEffect(() => {
    if (!browser || notificationSupport() !== "granted") return;
    const seen: string[] = JSON.parse(localStorage.getItem(SEEN) ?? "[]");
    const fresh = alerts.filter((a) => !seen.includes(a.key));
    if (!fresh.length) return;
    localStorage.setItem(SEEN, JSON.stringify([...seen, ...fresh.map((a) => a.key)].slice(-200)));
    void navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then((reg) => {
      for (const a of fresh.slice(0, 3)) void reg.showNotification(a.title, { body: a.body, tag: a.key, icon: "/icon.svg", data: a.href });
    });
  }, [alerts, browser]);
  return alerts;
}
