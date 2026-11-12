/* Bank reconciliation: match the cash book of a bank account with the bank statement. */
import { requirePerm } from "../permissions";
import type { BankRec, DB, Txn } from "../types";
import { accountOf, acctBal } from "../engine";
import { dshow, money, num, uid } from "../utils";

export const clearedMap = (db: DB) => db.bankClear ?? {};
export const recsOf = (db: DB, accountId?: string): BankRec[] => (db.bankRecs ?? []).filter((r) => !accountId || r.accountId === accountId).sort((a, b) => b.at.localeCompare(a.at));

const signed = (t: Txn) => (t.dir === "in" ? t.amount : -t.amount);

/** Cash-book entries of the account up to the statement date that the bank has not cleared yet. */
export const unclearedTxns = (db: DB, accountId: string, upTo: string): Txn[] =>
  db.txns.filter((t) => t.accountId === accountId && t.date <= upTo && !clearedMap(db)[t.id]).sort((a, b) => a.date.localeCompare(b.date));

/** Balance the bank should show: opening balance plus everything already cleared plus what is ticked now. */
export function reconciledBalance(db: DB, accountId: string, ticked: string[]): number {
  const a = accountOf(db, accountId);
  const set = new Set(ticked);
  const sum = db.txns.filter((t) => t.accountId === accountId && (clearedMap(db)[t.id] || set.has(t.id))).reduce((s, t) => s + signed(t), 0);
  return money(num(a?.opening) + sum);
}

export function saveReconciliation(d: DB, i: { accountId: string; statementDate: string; statementBalance: number; ticked: string[] }): BankRec {
  requirePerm(d, "finance.post");
  const a = accountOf(d, i.accountId);
  if (!a) throw new Error("Select a bank account");
  if (a.kind !== "Bank") throw new Error("Only bank accounts are reconciled");
  if (!i.statementDate) throw new Error("Enter the statement date");
  if (i.statementDate > d.businessDate) throw new Error("The statement date cannot be after the business date");
  if (!Number.isFinite(i.statementBalance)) throw new Error("Enter the closing balance shown on the statement");
  if (!i.ticked.length) throw new Error("Tick the entries that appear on the statement");
  const valid = new Set(unclearedTxns(d, i.accountId, i.statementDate).map((t) => t.id));
  if (i.ticked.some((id) => !valid.has(id))) throw new Error("Some ticked entries are not open for this statement date");
  const rec = reconciledBalance(d, i.accountId, i.ticked);
  if (Math.abs(rec - money(i.statementBalance)) > 0.005) throw new Error(`Not balanced: cleared entries give ${rec.toFixed(2)} but the statement shows ${money(i.statementBalance).toFixed(2)}`);
  const map = (d.bankClear ??= {});
  i.ticked.forEach((id) => (map[id] = i.statementDate));
  const r: BankRec = { id: uid(), accountId: i.accountId, statementDate: i.statementDate, statementBalance: money(i.statementBalance), bookBalance: money(acctBal(d, i.accountId, i.statementDate)), cleared: i.ticked.length, by: d.user.name, at: new Date().toISOString() };
  (d.bankRecs ??= []).push(r);
  return r;
}

/** Undo the latest reconciliation of an account (frees its entries again). */
export function undoLastReconciliation(d: DB, accountId: string) {
  requirePerm(d, "finance.post");
  const last = recsOf(d, accountId)[0];
  if (!last) throw new Error("Nothing to undo");
  const map = (d.bankClear ??= {});
  const ids = Object.keys(map).filter((id) => map[id] === last.statementDate && d.txns.find((t) => t.id === id)?.accountId === accountId);
  ids.forEach((id) => delete map[id]);
  d.bankRecs = (d.bankRecs ?? []).filter((r) => r.id !== last.id);
  return `${dshow(last.statementDate)} statement reopened`;
}
