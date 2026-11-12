/* Member deposits: fixed deposits (FD) and recurring deposits (RD). Cash moves through the cash book. */
import { requirePerm } from "../permissions";
import type { Deposit, DB } from "../types";
import { accountOf, addTxn, memberName, nextSeq } from "../engine";
import { daysBetween, money, num, uid } from "../utils";

export const depositsOf = (db: DB): Deposit[] => db.deposits ?? [];
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const DAYS_PER_MONTH = 30.4375;

/** Adds whole months, clamping to the month end (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

/** FD: interest compounds quarterly. */
export const fdMaturity = (principal: number, rate: number, months: number) => money(principal * Math.pow(1 + rate / 400, (4 * months) / 12));
/** RD: each instalment is paid at the start of its month and compounds quarterly until maturity. */
export function rdMaturity(inst: number, rate: number, months: number) {
  let total = 0;
  for (let k = 0; k < months; k++) total += inst * Math.pow(1 + rate / 400, (4 * (months - k)) / 12);
  return money(total);
}

export interface DepositInput {
  kind: "FD" | "RD";
  memberId: string;
  amount: number;
  rate: number;
  months: number;
  startDate: string;
  accountId: string;
  note?: string;
}

export function openDeposit(d: DB, i: DepositInput): Deposit {
  requirePerm(d, "finance.post");
  const member = d.members.find((m) => m.id === i.memberId);
  if (!member) throw new Error("Select a member");
  if (!member.active) throw new Error("This member is inactive");
  const amount = money(num(i.amount));
  if (!(amount > 0)) throw new Error(i.kind === "FD" ? "Enter the deposit amount" : "Enter the monthly instalment");
  if (amount > 1e8) throw new Error("Amount is too large");
  const rate = num(i.rate);
  if (!(rate >= 0 && rate <= 25)) throw new Error("Interest rate must be between 0 and 25%");
  const months = Math.round(num(i.months));
  if (!(months >= 3 && months <= 120)) throw new Error("Term must be between 3 and 120 months");
  if (!isIso(i.startDate)) throw new Error("Enter the start date");
  if (i.startDate > d.businessDate) throw new Error("The start date cannot be after the business date");
  if (!accountOf(d, i.accountId)) throw new Error("Select the cash / bank account the money goes into");
  const dep: Deposit = {
    id: uid(), no: `${i.kind}-${i.startDate.slice(0, 4)}-${String(nextSeq(d, i.kind === "FD" ? "fd" : "rd")).padStart(5, "0")}`, kind: i.kind, memberId: i.memberId,
    branchId: member.branchId, amount, rate, months, startDate: i.startDate, maturityDate: addMonths(i.startDate, months),
    maturityValue: i.kind === "FD" ? fdMaturity(amount, rate, months) : rdMaturity(amount, rate, months), accountId: i.accountId, status: "Active", paid: [], note: (i.note ?? "").trim(),
  };
  addTxn(d, { date: i.startDate, accountId: i.accountId, dir: "in", amount, type: i.kind === "FD" ? "FD Deposit" : "RD Instalment", ref: dep.no, narration: `${dep.no} ${memberName(d, i.memberId)}` });
  if (i.kind === "RD") dep.paid.push(i.startDate);
  (d.deposits ??= []).push(dep);
  return dep;
}

function monthsBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}
/** Instalments an RD should have received by `date` (one per month from the start). */
export const rdDueCount = (dep: Deposit, date: string) => Math.min(dep.months, Math.max(0, monthsBetween(dep.startDate, date) + 1));

export function collectRdInstalment(d: DB, id: string, accountId: string) {
  requirePerm(d, "collection.record");
  const dep = (d.deposits ?? []).find((x) => x.id === id);
  if (!dep || dep.kind !== "RD") throw new Error("Recurring deposit not found");
  if (dep.status !== "Active") throw new Error("This deposit is closed");
  if (dep.paid.length >= dep.months) throw new Error("All instalments are already paid");
  if (!accountOf(d, accountId)) throw new Error("Select an account");
  addTxn(d, { accountId, dir: "in", amount: dep.amount, type: "RD Instalment", ref: dep.no, narration: `${dep.no} instalment ${dep.paid.length + 1}/${dep.months} ${memberName(d, dep.memberId)}` });
  dep.paid.push(d.businessDate);
}

const PREMATURE_PENALTY = 1; // percentage points off the rate when closed early

/** Amount payable if the deposit is closed on `date`: at maturity the full value; earlier, simple interest at (rate minus 1%) for the time held. */
export function payoutOn(dep: Deposit, date: string): { principal: number; interest: number; total: number; premature: boolean } {
  const principal = dep.kind === "FD" ? dep.amount : money(dep.amount * dep.paid.length);
  if (date >= dep.maturityDate && (dep.kind === "FD" || dep.paid.length >= dep.months)) {
    return { principal, interest: money(dep.maturityValue - principal), total: dep.maturityValue, premature: false };
  }
  const rate = Math.max(0, dep.rate - PREMATURE_PENALTY) / 100;
  const held = (from: string) => Math.max(0, daysBetween(from, date));
  const interest = money(dep.kind === "FD" ? (dep.amount * rate * held(dep.startDate)) / 365 : dep.paid.reduce((s, p) => s + (dep.amount * rate * held(p)) / 365, 0));
  return { principal, interest, total: money(principal + interest), premature: true };
}

export function closeDeposit(d: DB, id: string, accountId: string) {
  requirePerm(d, "finance.post");
  const dep = (d.deposits ?? []).find((x) => x.id === id);
  if (!dep) throw new Error("Deposit not found");
  if (dep.status !== "Active") throw new Error("This deposit is already closed");
  if (!accountOf(d, accountId)) throw new Error("Select the account to pay from");
  const p = payoutOn(dep, d.businessDate);
  addTxn(d, { accountId, dir: "out", amount: p.principal, type: "Deposit Repayment", ref: dep.no, narration: `${dep.no} principal ${memberName(d, dep.memberId)}` });
  if (p.interest > 0) addTxn(d, { accountId, dir: "out", amount: p.interest, type: "Deposit Interest Paid", ref: dep.no, narration: `${dep.no} interest ${memberName(d, dep.memberId)}` });
  dep.status = "Closed";
  dep.closedOn = d.businessDate;
  dep.closeKind = p.premature ? "Premature" : "Matured";
  dep.payout = p.total;
  return p;
}

/** What is owed to the member on a deposit at `date`: principal received plus interest accrued so far (compounded quarterly). */
export function liability(dep: Deposit, date: string): number {
  if (dep.status !== "Active") return 0;
  const grow = (from: string) => Math.pow(1 + dep.rate / 400, (4 * Math.min(dep.months, Math.max(0, daysBetween(from, date)) / DAYS_PER_MONTH)) / 12);
  if (dep.kind === "FD") return money(dep.amount * grow(dep.startDate));
  return money(dep.paid.reduce((s, p) => s + dep.amount * grow(p), 0));
}

export const principalHeld = (dep: Deposit) => (dep.status !== "Active" ? 0 : dep.kind === "FD" ? dep.amount : dep.amount * dep.paid.length);
