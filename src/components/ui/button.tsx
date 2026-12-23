import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/format";

const VARIANT = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-muted",
  ghost: "text-ink-2 hover:bg-muted hover:text-ink",
  danger: "bg-danger text-surface hover:opacity-90",
  dangerGhost: "text-danger hover:bg-danger-soft",
};
const SIZE = { sm: "min-h-9 px-3 text-sm", md: "min-h-11 px-4 text-sm", icon: "size-11 shrink-0" };
type Look = { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE; className?: string };

export const buttonClass = ({ variant = "primary", size = "md", className }: Look = {}) =>
  cn("inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0", SIZE[size], VARIANT[variant], size === "icon" && "[&_svg]:size-5", className);

export function Button({ variant, size, className, loading, disabled, children, ...props }: ComponentProps<"button"> & Look & { loading?: boolean }) {
  return (
    <button type="button" {...props} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass({ variant, size, className })}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export function LinkButton({ variant, size, className, ...props }: ComponentProps<typeof Link> & Look & { children: ReactNode }) {
  return <Link {...props} className={buttonClass({ variant, size, className })} />;
}
