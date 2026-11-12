/* Read-only calculations shared by several screens. */
import type { DB } from "./types";
import { acctBal, activeLoans, loanOf, loanStats } from "./engine";
import { addDays } from "./utils";

export const inBranch = (x: { branchId?: string }, branchId?: string) => !branchId || x.branchId === branchId;

/** Cash-in-hand (cash + petty), bank balance and the total of all active accounts. */
export function cashTotals(db: DB) {
  const act = db.accounts.filter((a) => a.active);
  const cash = act.filter((a) => a.kind !== "Bank").reduce((s, a) => s + acctBal(db, a.id), 0);
  const bank = act.filter((a) => a.kind === "Bank").reduce((s, a) => s + acctBal(db, a.id), 0);
  return { cash, bank, total: cash + bank };
}

/** First day of the financial year (1 April) that contains the business date. */
export function fyStart(db: DB) {
  const y = +db.businessDate.slice(0, 4);
  const m = +db.businessDate.slice(5, 7);
  return `${m >= 4 ? y : y - 1}-04-01`;
}

export type Period = "Today" | "Weekly" | "Monthly" | "Yearly";
export function periodRange(db: DB, p: Period): [string, string] {
  const t = db.businessDate;
  if (p === "Today") return [t, t];
  if (p === "Weekly") return [addDays(t, -6), t];
  if (p === "Yearly") return [fyStart(db), t];
  return [t.slice(0, 8) + "01", t];
}

/** Sum of a payment field for payments dated in [from, to] on loans of the branch. */
export function sumPay(db: DB, from: string, to: string, branchId?: string, field: "total" | "principal" | "interest" | "pi" = "total") {
  return db.payments
    .filter((p) => p.date >= from && p.date <= to && inBranch(loanOf(db, p.loanId) ?? {}, branchId))
    .reduce((a, p) => a + (field === "pi" ? p.principal + p.interest : p[field]), 0);
}

/** Headline portfolio figures for the overview and executive dashboards. */
export function portfolio(db: DB, branchId?: string) {
  const loans = activeLoans(db).filter((l) => inBranch(l, branchId));
  const rows = loans.map((l) => ({ loan: l, stats: loanStats(db, l) }));
  const atRisk = rows.filter((r) => r.stats.overdue > 0);
  return {
    rows,
    count: loans.length,
    sanctioned: loans.reduce((a, l) => a + l.amount, 0),
    outstanding: rows.reduce((a, r) => a + r.stats.out, 0),
    overdue: atRisk.reduce((a, r) => a + r.stats.overdue, 0),
    atRiskCount: atRisk.length,
    atRiskOutstanding: atRisk.reduce((a, r) => a + r.stats.out, 0),
  };
}
