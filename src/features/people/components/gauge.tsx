import { cn } from "@/lib/utils";

/** Semi-circular score gauge (0-100). Green from 70, amber from 40, red below. */
export function Gauge({ value, label, caption }: { value: number; label: string; caption?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const tone = v >= 70 ? "text-success" : v >= 40 ? "text-warning" : "text-danger";
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 120 70" width="120" role="img" aria-label={`${label} ${caption ?? ""}`.trim()} className={tone}>
        <path d="M10 62 A50 50 0 0 1 110 62" className="stroke-muted" strokeWidth="11" fill="none" strokeLinecap="round" />
        <path d="M10 62 A50 50 0 0 1 110 62" pathLength={100} stroke="currentColor" strokeWidth="11" fill="none" strokeLinecap="round" strokeDasharray={`${v} 100`} />
        <text x="60" y="58" textAnchor="middle" fontSize="15" fontWeight="700" fill="currentColor">
          {label}
        </text>
      </svg>
      {caption && <p className={cn("text-xs text-muted-foreground")}>{caption}</p>}
    </div>
  );
}
