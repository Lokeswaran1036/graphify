import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium leading-5", {
  variants: {
    tone: {
      neutral: "bg-secondary text-secondary-foreground",
      primary: "bg-primary-soft text-primary",
      success: "bg-success-soft text-success",
      warning: "bg-warning-soft text-warning",
      danger: "bg-danger-soft text-danger",
      info: "bg-info-soft text-info",
    },
    dot: { true: "before:size-1.5 before:rounded-full before:bg-current", false: "" },
  },
  defaultVariants: { tone: "neutral", dot: false },
});

export type Tone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({ className, tone, dot, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone, dot }), className)} {...props} />;
}

/** Maps common business statuses to a tone so every screen colours them the same way. */
const STATUS_TONE: Record<string, Tone> = {
  active: "success", approved: "success", verified: "success", paid: "success", held: "success", passed: "success", complete: "success", completed: "success", cleared: "success", live: "success", disbursed: "success",
  pending: "warning", scheduled: "warning", draft: "warning", partial: "warning", "due today": "warning", conducted: "info", "pending approval": "warning", open: "warning",
  overdue: "danger", rejected: "danger", failed: "danger", defaulter: "danger", npa: "danger", voided: "neutral", cancelled: "neutral", reversed: "neutral",
  closed: "neutral", inactive: "neutral", disabled: "neutral", upcoming: "neutral",
};
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = STATUS_TONE[String(status).toLowerCase()] ?? "neutral";
  return (
    <Badge tone={tone} dot className={className}>
      {status}
    </Badge>
  );
}
