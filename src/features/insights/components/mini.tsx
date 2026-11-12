import * as React from "react";
import { cn } from "@/lib/utils";

/** Small bordered figure used inside cards (smaller than a StatCard). */
export function Mini({ label, value, sub, tone = "default", accent }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "default" | "success" | "danger" | "warning"; accent?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3" style={accent ? { borderTop: `3px solid ${accent}` } : undefined}>
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <p className={cn("tabular mt-0.5 text-lg font-semibold", tone === "success" && "text-success", tone === "danger" && "text-danger", tone === "warning" && "text-warning")}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function MiniGrid({ cols, children, className }: { cols: 2 | 3 | 4 | 6; children: React.ReactNode; className?: string }) {
  const map = { 2: "grid-cols-2", 3: "grid-cols-1 sm:grid-cols-3", 4: "grid-cols-2 sm:grid-cols-4", 6: "grid-cols-2 md:grid-cols-3 xl:grid-cols-6" } as const;
  return <div className={cn("grid gap-3", map[cols], className)}>{children}</div>;
}
