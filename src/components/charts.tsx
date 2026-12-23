import type { ReactNode } from "react";

const Tip = ({ children, className }: { children: ReactNode; className: string }) => (
  <span role="tooltip" className={`anim-fade pointer-events-none absolute bottom-full z-10 mb-1.5 hidden w-max max-w-48 rounded-md bg-ink px-2 py-1 text-xs text-bg group-hover:block group-focus-visible:block ${className}`}>{children}</span>
);

/** Batang mendatar untuk membandingkan jumlah; satu seri, nilai di ujung batang. */
export function BarList({ rows, unit }: { rows: { key: string; label: ReactNode; name: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[minmax(6rem,2fr)_3fr] items-center gap-3 text-sm">
          <span className="min-w-0">{r.label}</span>
          <span tabIndex={0} className="group flex min-w-0 items-center gap-2 py-1" aria-label={`${r.name}: ${r.value} ${unit}`}>
            <span className="relative h-3.5 rounded-r-sm bg-chart" style={{ width: `calc((100% - 2.5rem) * ${r.value / max})`, minWidth: r.value ? 3 : 0 }}><Tip className="left-0">{r.name}: {r.value} {unit}</Tip></span>
            <span className="text-xs text-ink-2 tabular-nums">{r.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Kolom per bulan. */
export function Columns({ rows, unit }: { rows: { key: string; label: string; name: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="grid h-52 auto-cols-fr grid-flow-col gap-2">
      {rows.map((r) => (
        <div key={r.key} tabIndex={0} className="group flex min-w-0 flex-col items-center" aria-label={`${r.name}: ${r.value} ${unit}`}>
          <div className="flex w-full flex-1 flex-col items-center justify-end border-b border-line-strong">
            <span className="mb-1 text-xs text-ink-2 tabular-nums">{r.value}</span>
            <span className="relative w-6 rounded-t-sm bg-chart" style={{ height: `${(r.value / max) * 85}%` }}><Tip className="left-1/2 -translate-x-1/2">{r.name}: {r.value} {unit}</Tip></span>
          </div>
          <span className="mt-1.5 text-xs text-ink-2">{r.label}</span>
        </div>
      ))}
    </div>
  );
}
