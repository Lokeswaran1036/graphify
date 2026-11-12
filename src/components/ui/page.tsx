"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { findNav } from "@/lib/nav";

/**
 * Page title block: a mono section label, a large tight headline (optionally continued in a muted second line),
 * a short description, and actions on the right. The label defaults to the current menu section.
 */
export function PageHeader({
  title,
  titleMuted,
  description,
  actions,
  meta,
  eyebrow,
  introHidden,
  intro,
}: {
  title: React.ReactNode;
  /** Muted continuation of the headline, shown on its own line. */
  titleMuted?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  backHref?: string;
  /** Small element shown beside the title (e.g. a status badge). */
  meta?: React.ReactNode;
  /** Overrides the default section label. */
  eyebrow?: React.ReactNode;
  /** Folds the title block (not the actions) away with a short animation, e.g. a welcome line that shows once. */
  introHidden?: boolean;
  /** Extra line shown with the title and folded away together with it (e.g. a live date and a countdown). */
  intro?: React.ReactNode;
}) {
  const pathname = usePathname();
  const label = eyebrow ?? findNav(pathname).group?.label;
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6 sm:gap-4 md:mb-8 md:gap-5">
      <div className="min-w-0">
      <div
        aria-hidden={introHidden || undefined}
        className={cn("min-w-0 transition-[max-height,max-width,opacity] duration-700 ease-out motion-reduce:transition-none", introHidden ? "pointer-events-none max-h-0 max-w-0 overflow-hidden opacity-0" : "max-h-96 max-w-full")}
      >
        {/* going back is the top bar's arrow; backHref stays accepted so existing pages keep compiling */}
        {label && <p className="eyebrow mb-3 hidden text-primary sm:block">{label}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[22px] font-extrabold leading-[1.08] min-[380px]:text-2xl tracking-[-0.04em] sm:text-[30px] lg:text-[34px] 2xl:text-[42px]">
            {title}
            {titleMuted && <span className="hidden text-muted-foreground sm:block">{titleMuted}</span>}
          </h1>
          {meta}
        </div>
        {intro && <div className="mt-1.5 sm:mt-2.5">{intro}</div>}
      </div>
        {description && <p className="mt-1.5 line-clamp-2 max-w-3xl text-[13px] leading-5 sm:mt-3 sm:line-clamp-none sm:text-[15px] sm:leading-6 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="actions-row flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Responsive grid helper for cards and tiles. */
export function Grid({ cols = 3, className, ...props }: React.HTMLAttributes<HTMLDivElement> & { cols?: 1 | 2 | 3 | 4 | 5 | 6 }) {
  const map = {
    1: "grid-cols-1",
    2: "grid-cols-1 md:grid-cols-2",
    3: "grid-cols-1 md:grid-cols-2 xl:grid-cols-3",
    4: "grid-cols-2 xl:grid-cols-4",
    5: "grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5",
    6: "grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6",
  } as const;
  return <div className={cn("grid gap-4", map[cols], className)} {...props} />;
}

const TONE = {
  default: "text-foreground",
  danger: "text-danger",
  success: "text-success",
  warning: "text-warning",
  primary: "text-primary",
} as const;

/** KPI tile: mono label, large figure, optional sub-text, icon and trend. */
export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "default",
  href,
  trend,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: keyof typeof TONE;
  href?: string;
  /** Positive = up. Shown as a coloured delta chip. */
  trend?: { value: string; positive?: boolean };
  className?: string;
}) {
  const inner = (
    <div
      className={cn(
        "group relative h-full overflow-hidden rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-card)] transition-all sm:p-5",
        href && "hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-pop)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="eyebrow min-w-0 text-muted-foreground max-sm:!text-[10px] max-sm:!tracking-[0.08em]">{label}</p>
        {Icon && (
          <span className="grid size-8 max-sm:hidden place-items-center rounded-lg border border-primary/20 bg-primary-soft text-primary">
            <Icon className="size-4" />
          </span>
        )}
      </div>
      <p className={cn("tabular mt-2 text-[clamp(1rem,5.2vw,1.625rem)] font-bold leading-tight tracking-[-0.035em] [overflow-wrap:anywhere] sm:mt-3 sm:text-[26px] sm:leading-none 2xl:text-[30px]", TONE[tone])}>{value}</p>
      <div className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
        {trend && (
          <span className={cn("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium", trend.positive ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
            {trend.positive ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
            {trend.value}
          </span>
        )}
        {sub && <span className="min-w-0 truncate">{sub}</span>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20">
      {inner}
    </Link>
  ) : (
    inner
  );
}

/** Horizontal stacked bar used for aging and mix breakdowns. */
export function StackBar({ parts }: { parts: { value: number; color: string; label?: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-foreground/[0.07]">
      {parts.map((p, i) => (
        <div key={i} title={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
      ))}
    </div>
  );
}

/** Thin progress bar (0-100). */
export function Progress({ value, tone = "primary" }: { value: number; tone?: "primary" | "success" | "warning" | "danger" }) {
  const c = { primary: "bg-primary", success: "bg-success", warning: "bg-warning", danger: "bg-danger" }[tone];
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
