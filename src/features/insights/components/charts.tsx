import * as React from "react";

/** Horizontal stacked bar with per-segment tooltips (taller variant of the kit StackBar). */
export function SegBar({ parts, height = 10 }: { parts: { value: number; color: string; label?: string }[]; height?: number }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return (
    <div className="flex overflow-hidden rounded-full bg-muted" style={{ height }} role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(", ")}>
      {total > 0 &&
        parts.map((p, i) => (
          <div key={i} title={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
        ))}
    </div>
  );
}

/** Two-slice donut with a centre label. `pct` is the share (0-100) of the first slice. */
export function Donut({ pct, first, second, center, size = 96 }: { pct: number; first: string; second: string; center: React.ReactNode; size?: number }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const a = (Math.max(0, Math.min(100, pct)) / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90" role="img" aria-label={`${Math.round(pct)}% group loans`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke={second} strokeWidth="16" />
        {a > 0 && <circle cx="50" cy="50" r={r} fill="none" stroke={first} strokeWidth="16" strokeDasharray={`${a} ${c - a}`} />}
      </svg>
      <div className="tabular absolute inset-0 grid place-items-center text-lg font-semibold">{center}</div>
    </div>
  );
}
