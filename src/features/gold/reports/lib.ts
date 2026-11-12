import type { DB } from "@/lib/types";
import { acctBal } from "@/lib/engine";
import { num } from "@/lib/utils";
import { dues, gold, outP, rateRow, valueOfItems } from "../lib/engine";
import type { Dues, GoldLoan } from "../lib/types";
import { sumK } from "../registers/bits";

export const monthStart = (db: DB) => `${db.businessDate.slice(0, 8)}01`;
export const paysIn = (db: DB, from: string, to: string) => gold(db).payments.filter((p) => !p.reversed && p.date >= from && p.date <= to);
export const loansIn = (db: DB, from: string, to: string) => gold(db).loans.filter((l) => l.date >= from && l.date <= to);
export const cashIn = (db: DB, kinds: string[]) => db.accounts.filter((a) => a.active && kinds.includes(a.kind)).reduce((a, x) => a + acctBal(db, x.id), 0);
export const projMonthly = (ls: GoldLoan[]) => ls.reduce((a, l) => a + (outP(l) * num(l.rate)) / 1200, 0);
/** Monthly bank interest on the money currently borrowed through repledge. */
export const projBank = (db: DB) => sumK(gold(db).batches.filter((b) => b.status === "Active"), (b) => (b.disbursed * num(b.rate)) / 100);

export interface LoanDues { l: GoldLoan; d: Dues }
export const withDues = (db: DB, ls: GoldLoan[], asOf?: string): LoanDues[] => ls.map((l) => ({ l, d: dues(db, l, asOf) }));

export interface Income {
  interest: number; penalty: number; fcl: number; pf: number; income: number;
  bankInt: number; bankFee: number; loss: number; expense: number;
}
/** Gold income and expense for a period: collections, processing fees, bank interest / fees and auction write-offs. */
export function incomeData(db: DB, from: string, to: string): Income {
  const g = gold(db);
  const pays = paysIn(db, from, to);
  const tx = db.txns.filter((t) => t.date >= from && t.date <= to);
  const interest = sumK(pays, "interest");
  const penalty = sumK(pays, "penalty");
  const fcl = sumK(pays, "fcl");
  const pf = sumK(loansIn(db, from, to), "pf");
  const bankInt = sumK(tx.filter((t) => t.type === "Repledge Interest Paid"), "amount");
  const bankFee = sumK(tx.filter((t) => t.type === "Repledge Fees Paid"), "amount");
  const loss = sumK(g.auctions.filter((a) => a.date >= from && a.date <= to), (a) => a.lossP || 0);
  return { interest, penalty, fcl, pf, income: interest + penalty + fcl + pf, bankInt, bankFee, loss, expense: bankInt + bankFee + loss };
}

/** Market value of a loan's gold, optionally at overridden 22ct / 24ct rates (what-if). */
export function valueAt(db: DB, l: GoldLoan, ov?: { c22?: unknown; c24?: unknown }) {
  const row = { ...rateRow(db) };
  if (ov && num(ov.c22) > 0) row.c22 = num(ov.c22);
  if (ov && num(ov.c24) > 0) row.c24 = num(ov.c24);
  return valueOfItems(db, l.items, row);
}

export const lastPaymentDate = (db: DB, l: GoldLoan) => gold(db).payments.filter((p) => p.loanId === l.id && !p.reversed).map((p) => p.date).sort().pop();
