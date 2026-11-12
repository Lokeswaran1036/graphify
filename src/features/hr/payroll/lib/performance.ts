import type { DB, Loan, Staff } from "@/lib/types";
import { instDone, instOwed, loanStats, payCls } from "@/lib/engine";
import { num } from "@/lib/utils";

export type PerfView = "Daily" | "Pending" | "Advance" | "Overdue & PAR" | "Period";
export const PERF_VIEWS: PerfView[] = ["Daily", "Pending", "Advance", "Overdue & PAR", "Period"];

export interface PerfFilter {
  from: string;
  to: string;
  branchId: string;
  staffId: string;
}

export interface PerfRow {
  s: Staff;
  loans: number;
  demand: number;
  carry: number;
  col: number;
  adv: number;
  pend: number;
  eff: number | null;
  tgt: number;
  achv: number | null;
  out: number;
  par0: number;
  par30: number;
  active: Loan[];
}

export const targetKey = (staffId: string, ms: string) => `${staffId}|${ms}`;

/** Per-staff demand, collection, efficiency, target achievement and PAR for a period. */
export function perfRows(db: DB, f: PerfFilter): PerfRow[] {
  const tm = f.to.slice(0, 7);
  const T = db.targets ?? {};
  return db.staff
    .filter((s) => s.active && (!f.branchId || s.branchId === f.branchId) && (!f.staffId || s.id === f.staffId))
    .map((s) => {
      const L = db.loans.filter((l) => l.agentId === s.id && l.status !== "Voided");
      const A = L.filter((l) => l.status === "Active");
      const demand = L.reduce((a, l) => a + l.schedule.filter((x) => x.due >= f.from && x.due <= f.to).reduce((q, x) => q + x.total, 0), 0);
      const carry = A.reduce((a, l) => a + l.schedule.filter((x) => !instDone(x) && x.due < f.from).reduce((q, x) => q + instOwed(x), 0), 0);
      const P = db.payments.filter((p) => p.date >= f.from && p.date <= f.to && L.some((l) => l.id === p.loanId));
      const col = P.reduce((a, p) => a + p.principal + p.interest, 0);
      const adv = P.reduce((a, p) => a + payCls(p).advance, 0);
      const tgt = T[targetKey(s.id, tm)] || 0;
      const stats = A.map((l) => loanStats(db, l));
      const out = stats.reduce((a, x) => a + x.out, 0);
      const p0 = stats.filter((x) => x.odDays > 0).reduce((a, x) => a + x.out, 0);
      const p30 = stats.filter((x) => x.odDays > 30).reduce((a, x) => a + x.out, 0);
      return {
        s, loans: A.length, demand, carry, col, adv, pend: Math.max(0, demand + carry - col),
        eff: demand + carry ? (col / (demand + carry)) * 100 : null,
        tgt, achv: tgt ? (col / tgt) * 100 : null, out,
        par0: out ? (p0 / out) * 100 : 0, par30: out ? (p30 / out) * 100 : 0, active: A,
      };
    });
}

export function saveTargets(db: DB, ms: string, values: Record<string, string>) {
  for (const v of Object.values(values)) {
    if (v.trim() !== "" && (!isFinite(Number(v)) || Number(v) < 0 || Number(v) > 1e10)) throw new Error("Targets must be numbers between 0 and 1,00,00,00,000");
  }
  const T = (db.targets ??= {});
  for (const [staffId, v] of Object.entries(values)) {
    const n = num(v);
    if (n) T[targetKey(staffId, ms)] = n;
    else delete T[targetKey(staffId, ms)];
  }
}
