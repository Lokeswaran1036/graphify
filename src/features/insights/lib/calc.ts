/* Pure calculations behind the dashboards, collections and reports. Every function takes the DB and returns plain data. */
import type { DB, Loan, ScheduleRow } from "@/lib/types";
import { activeLoans, instDone, instOwed, loanStats, payCls, type LoanStats } from "@/lib/engine";
import { inBranch } from "@/lib/selectors";

export const sumBy = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);

/* ------------------------------------------------------------------ dues of one loan */
export interface LoanDue {
  /** Everything unpaid on instalments due up to the date. */
  total: number;
  p: number;
  i: number;
  /** Part of `total` that fell due before the date. */
  od: number;
  first?: ScheduleRow;
  /** Days past due as of the date. */
  late: number;
  st: LoanStats;
}
export function loanDue(db: DB, l: Loan, date: string): LoanDue {
  const sc = l.schedule.filter((s) => !instDone(s) && s.due <= date);
  return {
    total: sumBy(sc, instOwed),
    p: sumBy(sc, (x) => x.principal - x.paidP),
    i: sumBy(sc, (x) => x.interest - x.paidI),
    od: sumBy(sc.filter((x) => x.due < date), instOwed),
    first: l.schedule.find((x) => !instDone(x)),
    late: loanStats(db, l, date).odDays,
    st: loanStats(db, l, date),
  };
}

/** The agent who collects on a date: the cover agent when the regular agent is marked absent. */
export function effAgent(db: DB, agentId: string, date: string): string {
  const c = (db.coverage ?? []).find((x: { date: string; absent: string }) => x.date === date && x.absent === agentId);
  return c ? c.cover : agentId;
}

/** Staff record of the logged-in user (legacy: matched by name). */
export const myStaffId = (db: DB) => db.staff.find((x) => x.name === db.user.name)?.id ?? "";

/* ------------------------------------------------------------------ group amount distribution */
export type DistMode = "Proportional" | "Sequential";
/** Splits a group amount over the members' dues. Never gives a member more than they owe. */
export function distribute(rows: { id: string; due: number }[], amount: number, mode: DistMode) {
  const due = sumBy(rows, (r) => r.due);
  const given: Record<string, number> = {};
  let left = Math.min(amount, due);
  if (mode === "Proportional") {
    for (const r of rows) given[r.id] = Math.min(r.due, Math.floor((Math.min(amount, due) * r.due) / due));
    left -= sumBy(Object.values(given), (v) => v);
    for (const r of rows) {
      if (left <= 0) break;
      const add = Math.min(left, r.due - given[r.id]);
      given[r.id] += add;
      left -= add;
    }
  } else {
    for (const r of rows) {
      const g = Math.min(left, r.due);
      given[r.id] = g;
      left -= g;
    }
  }
  return { given, due, over: Math.max(0, amount - due) };
}

/* ------------------------------------------------------------------ daily collection */
export interface DailyRow {
  l: Loan;
  dP: number;
  dI: number;
  reg: number;
  arr: number;
  adv: number;
  clo: number;
}
export function dailyData(db: DB, date: string, br?: string): DailyRow[] {
  const rows: DailyRow[] = [];
  db.loans
    .filter((l) => l.status !== "Voided" && inBranch(l, br))
    .forEach((l) => {
      const dem = l.schedule.filter((s) => s.due === date);
      const r: DailyRow = { l, dP: sumBy(dem, (s) => s.principal), dI: sumBy(dem, (s) => s.interest), reg: 0, arr: 0, adv: 0, clo: 0 };
      db.payments
        .filter((p) => p.loanId === l.id && p.date === date)
        .forEach((p) => {
          const c = payCls(p);
          r.reg += c.regular;
          r.arr += c.arrear;
          r.adv += c.advance;
          r.clo += c.closed;
        });
      if (r.dP + r.dI + r.reg + r.arr + r.adv + r.clo > 0) rows.push(r);
    });
  return rows;
}
export const dailyTotals = (rows: DailyRow[]) => {
  const dem = sumBy(rows, (r) => r.dP + r.dI);
  const reg = sumBy(rows, (r) => r.reg), arr = sumBy(rows, (r) => r.arr), adv = sumBy(rows, (r) => r.adv), clo = sumBy(rows, (r) => r.clo);
  return { dP: sumBy(rows, (r) => r.dP), dI: sumBy(rows, (r) => r.dI), dem, reg, arr, adv, clo, total: reg + arr + adv + clo, pending: Math.max(0, dem - reg) };
};

/* ------------------------------------------------------------------ DCB */
export interface DcbRow {
  l: Loan;
  dem: number;
  col: number;
  out: number;
}
export function dcbRows(db: DB, from: string, to: string, br?: string): DcbRow[] {
  return db.loans
    .filter((l) => l.status !== "Voided" && inBranch(l, br))
    .map((l) => ({
      l,
      dem: sumBy(l.schedule.filter((s) => s.due >= from && s.due <= to), (s) => s.total),
      col: sumBy(db.payments.filter((p) => p.loanId === l.id && p.date >= from && p.date <= to), (p) => p.principal + p.interest),
      out: l.status === "Active" ? loanStats(db, l).out : 0,
    }))
    .filter((r) => r.dem || r.col);
}

/* ------------------------------------------------------------------ overdue / aging */
export interface LoanRisk {
  l: Loan;
  s: LoanStats;
}
export const activeWithStats = (db: DB): LoanRisk[] => activeLoans(db).map((l) => ({ l, s: loanStats(db, l) }));
export const overdueRows = (db: DB, minDays: number) => activeWithStats(db).filter((r) => r.s.odDays >= minDays).sort((a, b) => b.s.odDays - a.s.odDays);

export const AGING_BUCKETS = [
  { name: "Current (0)", from: 0, to: 0, color: "var(--success)" },
  { name: "1-7 days", from: 1, to: 7, color: "color-mix(in srgb, var(--success) 55%, var(--warning))" },
  { name: "8-30 days", from: 8, to: 30, color: "var(--info)" },
  { name: "31-60 days", from: 31, to: 60, color: "var(--warning)" },
  { name: "61-90 days", from: 61, to: 90, color: "var(--danger)" },
  { name: "90+ days", from: 91, to: 99999, color: "color-mix(in srgb, var(--danger) 70%, black)" },
];
