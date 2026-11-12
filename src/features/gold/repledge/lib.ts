import type { DB } from "@/lib/types";
import { acctBal, accountOf, addTxn } from "@/lib/engine";
import { daysBetween, inr, inr2, money, num, uid } from "@/lib/utils";
import { activeBatchOf, gold, goldSeq, loanById, outP } from "../lib/engine";
import type { GoldBatch, GoldLoan } from "../lib/types";

/** Bank interest accrued on a batch: simple monthly rate on the disbursed amount, 30-day months. */
export function batchAccrued(b: GoldBatch, asOf: string): number {
  if (b.status === "Active") return money((b.disbursed * num(b.rate) / 100 * Math.max(0, daysBetween(b.activatedOn, asOf))) / 30);
  return b.status === "Closed" ? (b.closure?.interest ?? 0) : 0;
}

/** Processing fee in rupees for a repledge amount. */
export const batchFee = (amount: number, pf: unknown, pfType: string) => (pfType.startsWith("%") ? money((amount * num(pf)) / 100) : money(num(pf)));

/** Active loans whose gold is not yet repledged. */
export const repledgeable = (db: DB): GoldLoan[] => gold(db).loans.filter((l) => l.status === "Active" && !activeBatchOf(db, l));

export interface BatchInput {
  loanIds: string[]; bankId: string; bankName: string; bankBranch: string; accNo: string; holder: string;
  date: string; due: string; rate: number; amount: number; pf: number; pfType: string; appr: number; packet: string; remarks: string;
}

/** Validates and creates a batch in `Initiated` state, tagging its loans. Throws a readable Error. */
export function createBatch(d: DB, o: BatchInput): GoldBatch {
  const ls = o.loanIds.map((id) => loanById(d, id)).filter((l): l is GoldLoan => !!l);
  if (!ls.length) throw new Error("Select at least one loan for the batch");
  if (!o.bankName.trim()) throw new Error("Bank name is required");
  if (!o.date || !o.due || o.due <= o.date) throw new Error("Due date must be after the repledge date");
  if (o.rate < 0) throw new Error("Bank interest rate cannot be negative");
  const amt = money(o.amount);
  const out = ls.reduce((a, l) => a + outP(l), 0);
  if (!(amt > 0)) throw new Error("Enter the repledge amount");
  if (amt > out) throw new Error(`Repledge amount cannot exceed the total outstanding ${inr(out)} of the selected loans`);
  const fee = batchFee(amt, o.pf, o.pfType);
  const ap = money(o.appr);
  if (fee + ap >= amt) throw new Error("Fees must be less than the repledge amount");
  if (ls.some((l) => activeBatchOf(d, l))) throw new Error("A selected loan is already part of an active repledge batch");
  const b: GoldBatch = {
    id: uid(), no: goldSeq(d, "batch", 4, `RPB-${d.businessDate.slice(0, 4)}-`), loanIds: ls.map((l) => l.id), bankId: o.bankId, bankName: o.bankName.trim(),
    bankBranch: o.bankBranch, accNo: o.accNo, holder: o.holder, date: o.date, due: o.due, rate: o.rate, amount: amt, pfVal: o.pf, pfType: o.pfType, pfAmt: fee,
    appr: ap, packet: o.packet, remarks: o.remarks, status: "Initiated", disbursed: 0, activatedOn: "", closedOn: "",
  };
  gold(d).batches.push(b);
  ls.forEach((l) => { l.batchId = b.id; });
  return b;
}

const batchOf = (d: DB, id: string) => {
  const b = gold(d).batches.find((x) => x.id === id);
  if (!b) throw new Error("Batch not found");
  return b;
};
const batchLoans = (d: DB, b: GoldBatch) => b.loanIds.map((id) => loanById(d, id)).filter((l): l is GoldLoan => !!l);

/** Bank pays out: the gross funding is booked as received and the fees as a separate outflow. */
export function activateBatch(d: DB, id: string, f: { amount: number; date: string; accountId: string }) {
  const b = batchOf(d, id);
  if (b.status !== "Initiated") throw new Error("Only an initiated batch can be activated");
  const a = money(f.amount);
  if (!(a > 0)) throw new Error("Enter the disbursed amount");
  if (a > b.amount) throw new Error(`Disbursed amount cannot exceed the repledge amount ${inr(b.amount)}`);
  if (!f.date || f.date < b.date) throw new Error("Activation date cannot be before the repledge date");
  if (!f.accountId || !accountOf(d, f.accountId)) throw new Error("Cash / Bank Account is required");
  const fees = b.pfAmt + b.appr;
  b.disbursed = a;
  b.activatedOn = f.date;
  b.accountId = f.accountId;
  b.status = "Active";
  addTxn(d, { date: f.date, accountId: f.accountId, dir: "in", amount: a + fees, type: "Repledge Funding Received", ref: b.no, narration: `Bank funding received — Batch ${b.no} (${b.bankName})`, batchId: b.id });
  if (fees > 0) addTxn(d, { date: f.date, accountId: f.accountId, dir: "out", amount: fees, type: "Repledge Fees Paid", ref: b.no, narration: `Repledge fees on activation — Batch ${b.no} (Proc: ${inr(b.pfAmt)}, Appr: ${inr(b.appr)})`, batchId: b.id });
}

export function cancelBatch(d: DB, id: string, reason: string) {
  const b = batchOf(d, id);
  if (b.status !== "Initiated") throw new Error("Only an initiated batch can be cancelled");
  if (!reason.trim()) throw new Error("Enter a cancellation reason");
  b.status = "Cancelled";
  b.cancelReason = reason.trim();
  b.closedOn = d.businessDate;
  batchLoans(d, b).forEach((l) => { if (l.batchId === b.id) l.batchId = ""; });
}

/** Releases the gold: repays the bank principal and the interest (closure amount minus principal). */
export function closeBatch(d: DB, id: string, f: { amount: number; date: string; accountId: string }) {
  const b = batchOf(d, id);
  if (b.status !== "Active") throw new Error("Only an active batch can be closed");
  const a = money(f.amount);
  if (!f.date || f.date < b.activatedOn) throw new Error("Closure date cannot be before activation");
  if (f.date > d.businessDate) throw new Error("Closure date cannot be in the future");
  const ac = accountOf(d, f.accountId);
  if (!ac) throw new Error("Cash / Bank Account is required");
  if (a < b.disbursed) throw new Error(`Closure amount cannot be less than the bank principal ${inr(b.disbursed)}`);
  if (acctBal(d, ac.id) < a) throw new Error(`Insufficient balance in ${ac.name}: ${inr2(acctBal(d, ac.id))}`);
  const intr = a - b.disbursed;
  addTxn(d, { date: f.date, accountId: ac.id, dir: "out", amount: b.disbursed, type: "Repledge Repayment", ref: b.no, narration: `Repledge principal repaid — Batch ${b.no}`, batchId: b.id });
  if (intr > 0) addTxn(d, { date: f.date, accountId: ac.id, dir: "out", amount: intr, type: "Repledge Interest Paid", ref: b.no, narration: `Repledge interest paid — Batch ${b.no}`, batchId: b.id });
  b.status = "Closed";
  b.closedOn = f.date;
  b.closure = { amount: a, principal: b.disbursed, interest: intr, accountId: ac.id };
  batchLoans(d, b).forEach((l) => { if (l.batchId === b.id) l.batchId = ""; });
}
