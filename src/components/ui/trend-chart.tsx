"use client";

import * as React from "react";

export interface TrendPoint { lab: string; a: number; b: number }

/** Compact rupee axis label: 1.2L, 45K. */
const short = (n: number) => (n >= 1e7 ? `${+(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `${+(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `${+(n / 1e3).toFixed(0)}K` : String(Math.round(n)));
const nice = (v: number) => {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v))));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};

/**
 * Two-series column chart: rounded gradient bars, soft grid, a hover / tap highlight on the month
 * and a floating glass card that shows both values. Works with touch (tap a month) and keyboard (arrow keys).
 */
export function TrendChart({ points, aLabel, bLabel }: { points: TrendPoint[]; aLabel: string; bLabel: string }) {
  const [active, setActive] = React.useState<number | null>(null);
  const W = 640, H = 260, L = 38, T = 10, B = 26;
  const top = nice(Math.max(1, ...points.flatMap((p) => [p.a, p.b])));
  const ih = H - T - B;
  const slot = (W - L) / points.length;
  const y = (v: number) => T + ih - (v / top) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const cur = active === null ? null : points[active];
  const id = React.useId().replace(/:/g, "");

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setActive((a) => Math.min(points.length - 1, (a ?? -1) + 1));
    else if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? points.length) - 1));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="relative" onMouseLeave={() => setActive(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="max-h-72 w-full touch-manipulation outline-none" role="img" aria-label={`${aLabel} versus ${bLabel} by month`} tabIndex={0} onKeyDown={onKey} onBlur={() => setActive(null)}>
        <defs>
          <linearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--primary)" /><stop offset="1" stopColor="var(--primary)" stopOpacity="0.45" /></linearGradient>
          <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--info)" /><stop offset="1" stopColor="var(--info)" stopOpacity="0.4" /></linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} className="stroke-border" strokeDasharray={t === 0 ? undefined : "3 5"} />
            <text x={L - 6} y={y(t) + 3} fontSize="9" textAnchor="end" className="fill-muted-foreground">{short(t)}</text>
          </g>
        ))}
        {points.map((p, i) => {
          const x = L + i * slot;
          const bw = Math.max(4, slot / 2 - 7);
          const on = active === i;
          return (
            <g key={p.lab} onMouseEnter={() => setActive(i)} onClick={() => setActive(on ? null : i)} style={{ cursor: "pointer" }}>
              <rect x={x} y={T} width={slot} height={ih} rx="8" className={on ? "fill-foreground/[0.06]" : "fill-transparent"} />
              <rect x={x + slot / 2 - bw - 1.5} y={y(p.a)} width={bw} height={Math.max(p.a > 0 ? 3 : 0, H - B - y(p.a))} rx="4" fill={`url(#${id}a)`} opacity={active === null || on ? 1 : 0.45} />
              <rect x={x + slot / 2 + 1.5} y={y(p.b)} width={bw} height={Math.max(p.b > 0 ? 3 : 0, H - B - y(p.b))} rx="4" fill={`url(#${id}b)`} opacity={active === null || on ? 1 : 0.45} />
              <text x={x + slot / 2} y={H - 9} fontSize="9" textAnchor="middle" className={on ? "fill-foreground font-semibold" : "fill-muted-foreground"}>{p.lab}</text>
            </g>
          );
        })}
      </svg>
      {cur && active !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-foreground/10 bg-background/85 px-2 py-1 text-[10px] leading-[14px] shadow-[var(--shadow-pop)] backdrop-blur-xl"
          style={{ left: `${Math.min(82, Math.max(18, ((L + (active + 0.5) * slot) / W) * 100))}%` }}
          role="status"
        >
          <p className="text-[8.5px] font-semibold uppercase tracking-wide text-muted-foreground">{cur.lab}</p>
          <p className="flex items-center justify-between gap-2"><span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-primary" />{aLabel}</span><b className="tabular-nums">₹{short(cur.a)}</b></p>
          <p className="flex items-center justify-between gap-2"><span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-info" />{bLabel}</span><b className="tabular-nums">₹{short(cur.b)}</b></p>
        </div>
      )}
      <p className="mt-2 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[4px] bg-primary" />{aLabel}</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[4px] bg-info" />{bLabel}</span>
      </p>
    </div>
  );
}
