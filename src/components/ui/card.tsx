import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-border bg-card text-card-foreground shadow-[var(--shadow-card)]", className)} {...props} />;
}

/**
 * Panel heading. `eyebrow` is the small mono label above the title, `index` the muted section number on the right
 * (e.g. eyebrow="New simulation" index="01").
 */
export function CardHeader({
  className,
  title,
  description,
  actions,
  eyebrow,
  index,
  children,
  ...props
}: Omit<React.HTMLAttributes<HTMLDivElement>, "title"> & {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  index?: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4", className)} {...props}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2 text-primary">{eyebrow}</p>}
        {title && <h3 className="text-lg font-bold leading-6 tracking-[-0.025em]">{title}</h3>}
        {description && <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>}
        {children}
      </div>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        {actions}
        {index && <span className="eyebrow text-muted-foreground/70">{index}</span>}
      </div>
    </div>
  );
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-4 pb-4 sm:px-6 sm:pb-6", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-border bg-foreground/[0.025] px-4 py-3 sm:px-6 sm:py-3.5", className)} {...props} />;
}

/** Small mono section label inside cards and forms. */
export function SectionLabel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("eyebrow text-muted-foreground", className)} {...props} />;
}

/** Key / value row used in summaries. */
export function KV({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1.5 text-sm", className)}>
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular text-right font-medium">{children}</span>
    </div>
  );
}
