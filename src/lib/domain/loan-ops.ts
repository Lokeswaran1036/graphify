/* Lifecycle operations on a disbursed MFI loan: foreclosure, void, reschedule, amendment.
   Mutating functions take a *draft* (use inside store.update) and throw Error with a user-readable message. */
import { requirePerm } from "../permissions";
import type { DB, Loan, Payment } from "../types";
import { FREQ, accountOf, addPeriod, addTxn, instDone, loanStats, nextSeq } from "../engine";
import { addDays, daysBetween, isIso, money, uid } from "../utils";
import { MFI_FEE_TYPES } from "./loan-requests";

/* ------------------------------------------------------------- foreclosure */
export interface ForeclosureQuote {
  /** Outstanding principal. */
  out: number;
  /** Interest of instalments already due (future interest is waived). */
  intDue: number;
  charge: number;
  total: number;
}

export function foreclosureQuote(db: DB, l: Pick<Loan, "schedule">, chargePct = 0): ForeclosureQuote {
  const s = loanStats(db, l);
  const intDue = l.schedule.filter((x) => !instDone(x) && x.due <= db.businessDate).reduce((a, x) => a + (x.interest - x.paidI), 0);
  const charge = money((s.out * chargePct) / 100);
  return { out: s.out, intDue, charge, total: s.out + intDue + charge };
}

/** Default pre-closure charge: the loan's own percentage while the lock-in period has not passed. */
export function defaultForeclosureCharge(db: DB, l: Loan): { pct: number; applies: boolean; age: number } {
  const age = daysBetween(l.disbDate, db.businessDate);
  const pct = Number(l.preclosePct ?? 0);
  const lock = Number(l.lockIn ?? 0);
  const applies = pct > 0 && (!(lock > 0) || age <= lock);
  return { pct: applies ? pct : 0, applies, age };
}

/** Collects the closing amount, marks every instalment settled and closes the loan. Also used by top-up. */
export function settleLoan(d: DB, l: Loan, chargePct: number, accountId: string, o: { type?: string; label?: string } = {}): Payment {
  if (l.status !== "Active") throw new Error("Only an active loan can be settled");
  const acc = accountOf(d, accountId);
  if (!acc) throw new Error("Select a valid cash / bank account");
  const fa = foreclosureQuote(d, l, chargePct);
  const t = d.businessDate;
  let p0 = 0;
  let i0 = 0;
  l.schedule.forEach((x) => {
    if (instDone(x)) return;
    const ip = x.due <= t ? x.interest - x.paidI : 0;
    i0 += ip;
    p0 += x.principal - x.paidP;
    x.paidI += ip;
    x.interest = x.paidI;
    x.paidP = x.principal;
    x.total = x.principal + x.interest;
    x.paidOn = t;
  });
  const pay: Payment = {
    id: uid(),
    receipt: "MFR" + t.slice(2, 4) + t.slice(5, 7) + nextSeq(d, "receipt"),
    loanId: l.id, memberId: l.memberId, date: t, type: o.type || "FullClosure",
    principal: p0, interest: i0, penalty: fa.charge, total: p0 + i0 + fa.charge, mode: acc.kind, accountId, by: d.user.name,
  };
  d.payments.push(pay);
  addTxn(d, { accountId, dir: "in", amount: pay.total, type: "MFI EMI", ref: pay.receipt, narration: (o.label || "Foreclosure ") + l.no });
  l.status = "Closed";
  l.closedOn = t;
  return pay;
}

export function foreclose(d: DB, loanId: string, chargeRaw: string | number, accountId: string): Payment {
  requirePerm(d, "loan.manage");
  const l = d.loans.find((x) => x.id === loanId);
  if (!l || l.status !== "Active") throw new Error("This loan is no longer active");
  const raw = String(chargeRaw).trim();
  const pct = Number(raw);
  if (raw === "" || !isFinite(pct) || pct < 0 || pct > 100) throw new Error("Foreclosure charge must be between 0 and 100%");
  if (!accountId || !accountOf(d, accountId)) throw new Error("Select an account");
  return settleLoan(d, l, pct, accountId);
}

/* -------------------------------------------------------------------- void */
export function voidLoan(d: DB, loanId: string) {
  requirePerm(d, "loan.manage");
  const l = d.loans.find((x) => x.id === loanId);
  if (!l || l.status !== "Active") throw new Error("Only an active loan can be voided");
  if (!d.policy.loanVoid) throw new Error("Voiding a disbursement is switched off in the accounting policy");
  if (d.payments.some((p) => p.loanId === l.id)) throw new Error("Cannot void: payments already collected against this loan");
  if (l.topupOf) throw new Error("Cannot void a top-up loan: it closed the previous loan");
  // reverse the disbursement and any fee income posted with it
  d.txns
    .filter((t) => t.ref === l.no && (t.type === "MFI Disbursement" || MFI_FEE_TYPES.includes(t.type)))
    .forEach((t) => addTxn(d, { accountId: t.accountId, dir: t.dir === "out" ? "in" : "out", amount: t.amount, type: "Loan Void", ref: l.no, narration: "Void of " + l.no }));
  l.status = "Voided";
}

/* -------------------------------------------------------------- reschedule */
/** "shift": every unpaid EMI moves by the same number of days. "change": next EMI moves to the date and later ones follow the frequency. */
export function rescheduleLoan(d: DB, loanId: string, newDate: string, kind: "shift" | "change"): { moved: boolean; delta: number } {
  requirePerm(d, "loan.manage");
  const l = d.loans.find((x) => x.id === loanId);
  if (!l || l.status !== "Active") throw new Error("Only an active loan can be rescheduled");
  if (!newDate || !isIso(newDate)) throw new Error("Pick a date");
  if (newDate <= l.disbDate) throw new Error("New date must be after the disbursement date");
  const unpaid = l.schedule.filter((x) => !instDone(x));
  if (!unpaid.length) throw new Error("There are no unpaid instalments to move");
  const delta = daysBetween(unpaid[0].due, newDate);
  if (!delta) return { moved: false, delta };
  if (kind === "shift") unpaid.forEach((x) => (x.due = addDays(x.due, delta)));
  else unpaid.forEach((x, k) => (x.due = addPeriod(newDate, l.freq, k)));
  return { moved: true, delta };
}

/* ------------------------------------------------------------------- amend */
export function amendLoan(d: DB, loanId: string, v: { purpose: string; agentId: string; remarks: string }) {
  requirePerm(d, "loan.manage");
  const l = d.loans.find((x) => x.id === loanId);
  if (!l) throw new Error("Loan not found");
  l.purpose = v.purpose;
  l.agentId = v.agentId;
  l.remarks = v.remarks;
}

/* ----------------------------------------------------------------- helpers */
/** Effective annual cost (IRR) of the loan to the borrower, in % p.a. */
export function loanIrr(l: Pick<Loan, "schedule" | "netDisb" | "freq"> & { grossNet?: unknown }): number {
  const flows = l.schedule.map((s) => s.total);
  const net = typeof l.grossNet === "number" ? l.grossNet : l.netDisb;
  const f = (r: number) => flows.reduce((a, x, i) => a + x / Math.pow(1 + r, i + 1), 0) - net;
  if (!flows.length || f(0) < 0) return 0;
  let lo = 0;
  let hi = 1;
  while (f(hi) > 0 && hi < 1e4) hi *= 2;
  for (let i = 0; i < 90; i++) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) lo = m;
    else hi = m;
  }
  return ((lo + hi) / 2) * FREQ[l.freq].n * 100;
}

/** 1-based position of this loan among the member's loans (rejected and voided ones do not count). */
export function loanCycle(db: DB, l: Pick<Loan, "id" | "memberId">): number {
  const all = [...db.loans, ...((db.loanReqs ?? []) as Loan[])]
    .filter((x) => x.memberId === l.memberId && x.status !== "Rejected" && x.status !== "Voided")
    .sort((a, b) => a.no.localeCompare(b.no));
  return Math.max(1, all.findIndex((x) => x.id === l.id) + 1);
}
