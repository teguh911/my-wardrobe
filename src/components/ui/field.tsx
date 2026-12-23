"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/format";

const control =
  "w-full min-w-0 rounded-lg border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-ink-2/70 focus-visible:outline-offset-0 aria-invalid:border-danger disabled:bg-muted disabled:text-ink-2 sm:text-sm";

type Extra = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };
export function Field({ label, hint, error, children, className, optional }: {
  label: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: (props: Extra) => ReactNode;
}) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-ink-2"> (opsional)</span>}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined} className={cn("mt-1.5 text-xs", error ? "text-danger" : "text-ink-2")}>{note}</p>}
    </div>
  );
}
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input {...p} className={cn(control, "h-11", className)} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea rows={3} {...p} className={cn(control, "py-2.5", className)} />;
export function Select({ options, placeholder, className, ...p }: ComponentProps<"select"> & { options: readonly { id: string; label: string }[]; placeholder?: string }) {
  return (
    <select {...p} className={cn(control, "h-11", className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}
/** Input Rupiah dengan pemisah ribuan. */
export function MoneyInput({ value, onChange, ...p }: Omit<ComponentProps<"input">, "value" | "onChange"> & { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-ink-2">Rp</span>
      <Input {...p} inputMode="numeric" className="pl-10" value={value === null ? "" : value.toLocaleString("id-ID")}
        onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 11); onChange(d ? Number(d) : null); }} />
    </div>
  );
}
export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {description && <p id={`${id}-d`} className="text-xs text-ink-2">{description}</p>}
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={description ? `${id}-d` : undefined} disabled={disabled} onClick={() => onChange(!checked)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50", checked ? "bg-accent" : "bg-line-strong")}>
        <span className={cn("absolute top-1 left-1 size-5 rounded-full bg-surface shadow transition-transform", checked && "translate-x-5")} />
      </button>
    </div>
  );
}
export function Chip({ active, className, ...p }: ComponentProps<"button"> & { active: boolean }) {
  return (
    <button type="button" aria-pressed={active} {...p}
      className={cn("inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors disabled:opacity-40", active ? "border-ink bg-ink text-bg" : "border-line-strong bg-surface text-ink-2 hover:text-ink", className)} />
  );
}
/** Pilihan tunggal berbentuk segmen (mis. bulan/minggu, grid/list). */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; label: string; options: { id: T; label: ReactNode; title?: string }[] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex shrink-0 rounded-lg border border-line-strong bg-surface p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} aria-label={o.title} title={o.title} onClick={() => onChange(o.id)}
          className={cn("flex min-h-9 min-w-10 items-center justify-center gap-1.5 rounded-md px-3 text-sm transition-colors [&_svg]:size-4", value === o.id ? "bg-muted font-medium text-ink" : "text-ink-2 hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
