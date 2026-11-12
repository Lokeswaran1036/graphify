import type { ScheduleRow } from "@/lib/types";
import { dshort, inr } from "@/lib/utils";

/** Compact amortization table: due date, principal, interest, EMI and balance after each instalment. */
export function SchedulePreview({ rows, principal, maxHeight = "20rem" }: { rows: ScheduleRow[]; principal: number; maxHeight?: string }) {
  const balances = rows.reduce<number[]>((acc, s) => [...acc, (acc.length ? acc[acc.length - 1] : principal) - s.principal], []);
  return (
    <div className="overflow-auto rounded-lg border border-border" style={{ maxHeight }}>
      <table className="tabular w-full text-[13px]">
        <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">#</th>
            <th className="px-3 py-2 text-left font-semibold">Due date</th>
            <th className="px-3 py-2 text-right font-semibold">Principal</th>
            <th className="px-3 py-2 text-right font-semibold">Interest</th>
            <th className="px-3 py-2 text-right font-semibold">EMI</th>
            <th className="px-3 py-2 text-right font-semibold">Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s, i) => (
            <tr key={s.n} className="border-t border-border/70">
              <td className="px-3 py-1.5">{s.n}</td>
              <td className="px-3 py-1.5">{dshort(s.due)}</td>
              <td className="px-3 py-1.5 text-right">{inr(s.principal)}</td>
              <td className="px-3 py-1.5 text-right">{inr(s.interest)}</td>
              <td className="px-3 py-1.5 text-right font-medium">{inr(s.total)}</td>
              <td className="px-3 py-1.5 text-right text-muted-foreground">{inr(Math.max(0, balances[i]))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
