import type { DB } from "@/lib/types";
import { MFI_FEE_TYPES, type LoanRequest } from "@/lib/domain/loan-requests";

export interface LedgerCheckRow { label: string; loan: number; ledger: number; ok: boolean }

const total = <T>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);

/** Cross-checks the loan record against its receipts and the cash book. */
export function ledgerCheck(db: DB, l: LoanRequest): LedgerCheckRow[] {
  const pays = db.payments.filter((p) => p.loanId === l.id);
  // cash out less the fees posted back in = what the member received
  const disbursed =
    total(db.txns.filter((t) => t.type === "MFI Disbursement" && t.ref === l.no), (t) => t.amount) -
    total(db.txns.filter((t) => MFI_FEE_TYPES.includes(t.type) && t.ref === l.no), (t) => t.amount);
  const collected = total(db.txns.filter((t) => t.type === "MFI EMI" && pays.some((p) => p.receipt === t.ref)), (t) => t.amount);
  const expected = l.grossNet != null ? l.grossNet : l.netDisb;
  const sc = l.schedule;
  const rows: [string, number, number][] = [
    ["Schedule principal = loan amount", total(sc, (s) => s.principal), l.amount],
    ["Principal paid (schedule) = principal in receipts", total(sc, (s) => s.paidP), total(pays, (p) => p.principal)],
    ["Interest paid (schedule) = interest in receipts", total(sc, (s) => s.paidI), total(pays, (p) => p.interest)],
    ["Disbursement postings in cash book = net disbursed", disbursed, expected],
    ["Collection postings in cash book = receipts total", collected, total(pays, (p) => p.total)],
  ];
  return rows.map(([label, loan, ledger]) => ({ label, loan, ledger, ok: Math.abs(loan - ledger) < 1 }));
}
