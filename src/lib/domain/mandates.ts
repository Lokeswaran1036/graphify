/* E-mandates: standing bank debit instructions for loan EMIs.
   The app keeps the mandate register and the presentation file; there is no live bank link, so the bank's result
   (paid or returned) is entered by hand when the settlement file comes back. */
import { requirePerm } from "../permissions";
import type { DB, Mandate, MandatePresentation } from "../types";
import { loanStats, memberName, nextSeq, recordPayment } from "../engine";
import { dshow, money, num, uid } from "../utils";

export const MAX_BOUNCES = 3;
export const mandatesOf = (db: DB): Mandate[] => db.mandates ?? [];
export const presentationsOf = (db: DB): MandatePresentation[] => db.presentations ?? [];

const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export interface MandateInput {
  loanId: string;
  bankName: string;
  accNo: string;
  ifsc: string;
  maxAmount: number;
  startDate: string;
  endDate: string;
}

export function registerMandate(d: DB, i: MandateInput): Mandate {
  requirePerm(d, "finance.post");
  const loan = d.loans.find((l) => l.id === i.loanId);
  if (!loan || loan.status !== "Active") throw new Error("Select an active loan");
  if (mandatesOf(d).some((m) => m.loanId === loan.id && (m.status === "Registered" || m.status === "Active" || m.status === "Suspended"))) throw new Error("This loan already has a live mandate: cancel it first");
  const bank = i.bankName.trim();
  if (bank.length < 2) throw new Error("Enter the bank name");
  const acc = i.accNo.replace(/\s/g, "");
  if (!/^\d{9,18}$/.test(acc)) throw new Error("Account number must be 9 to 18 digits");
  const ifsc = i.ifsc.trim().toUpperCase();
  if (!IFSC.test(ifsc)) throw new Error("IFSC must look like SBIN0001234");
  const max = money(num(i.maxAmount));
  if (!(max > 0)) throw new Error("Enter the maximum amount per debit");
  if (max < loan.emi) throw new Error(`The maximum per debit must cover one EMI (${loan.emi})`);
  if (!i.startDate || !i.endDate) throw new Error("Enter the start and end dates");
  if (i.endDate <= i.startDate) throw new Error("End date must be after the start date");
  const lastDue = loan.schedule[loan.schedule.length - 1]?.due ?? i.endDate;
  if (i.endDate < lastDue) throw new Error("The mandate must run until the last EMI date (" + dshow(lastDue) + ")");
  const m: Mandate = {
    id: uid(), no: `EM-${d.businessDate.slice(0, 4)}-${nextSeq(d, "mandate")}`, loanId: loan.id, memberId: loan.memberId, bankName: bank, accLast4: acc.slice(-4), ifsc,
    maxAmount: max, startDate: i.startDate, endDate: i.endDate, status: "Registered", bounces: 0, createdBy: d.user.name, createdOn: d.businessDate,
  };
  (d.mandates ??= []).push(m);
  return m;
}

const find = (d: DB, id: string) => {
  const m = (d.mandates ?? []).find((x) => x.id === id);
  if (!m) throw new Error("Mandate not found");
  return m;
};

/** The bank has accepted the mandate (or an Admin re-enables a suspended one). */
export function activateMandate(d: DB, id: string) {
  requirePerm(d, "finance.post");
  const m = find(d, id);
  if (m.status !== "Registered" && m.status !== "Suspended") throw new Error("Only a registered or suspended mandate can be activated");
  m.status = "Active";
  m.bounces = 0;
}

export function cancelMandate(d: DB, id: string, reason: string) {
  requirePerm(d, "finance.post");
  const m = find(d, id);
  if (m.status === "Cancelled") throw new Error("Already cancelled");
  if (reason.trim().length < 3) throw new Error("Enter a reason (at least 3 characters)");
  m.status = "Cancelled";
  m.cancelReason = reason.trim();
  (d.presentations ??= []).filter((p) => p.mandateId === id && p.status === "Pending").forEach((p) => { p.status = "Failed"; p.reason = "Mandate cancelled"; p.settledOn = d.businessDate; });
}

/** For every active mandate whose loan has an instalment due up to `date`, adds one pending debit. Returns how many were created. */
export function presentDue(d: DB, date: string): number {
  requirePerm(d, "finance.post");
  let n = 0;
  for (const m of mandatesOf(d)) {
    if (m.status !== "Active" || date < m.startDate || date > m.endDate) continue;
    const loan = d.loans.find((l) => l.id === m.loanId);
    if (!loan || loan.status !== "Active") continue;
    if (presentationsOf(d).some((p) => p.mandateId === m.id && p.status === "Pending")) continue;
    const due = money(loanStats(d, loan, date).dueUpTo(date));
    if (!(due > 0)) continue;
    (d.presentations ??= []).push({ id: uid(), mandateId: m.id, loanId: loan.id, due: date, amount: Math.min(due, m.maxAmount), status: "Pending", presentedOn: d.businessDate });
    n++;
  }
  return n;
}

/** Records the bank's answer. A paid debit becomes a normal EMI receipt in the chosen bank account; returns count against the mandate. */
export function settlePresentation(d: DB, id: string, o: { success: boolean; accountId?: string; reason?: string }) {
  requirePerm(d, "finance.post");
  const p = (d.presentations ?? []).find((x) => x.id === id);
  if (!p) throw new Error("Debit not found");
  if (p.status !== "Pending") throw new Error("This debit is already settled");
  const m = find(d, p.mandateId);
  const loan = d.loans.find((l) => l.id === p.loanId);
  if (o.success) {
    if (!loan || loan.status !== "Active") throw new Error("The loan is no longer active");
    if (!o.accountId) throw new Error("Select the bank account the money arrived in");
    const acc = d.accounts.find((a) => a.id === o.accountId);
    if (!acc || acc.kind !== "Bank") throw new Error("An e-mandate debit lands in a bank account");
    const pay = recordPayment(d, loan, { amount: p.amount, accountId: o.accountId, type: "EMI", mode: "E-Mandate" });
    p.status = "Success";
    p.paymentId = pay.id;
    p.receipt = pay.receipt;
    m.bounces = 0;
  } else {
    if ((o.reason ?? "").trim().length < 3) throw new Error("Enter the bank's return reason");
    p.status = "Failed";
    p.reason = o.reason!.trim();
    m.bounces += 1;
    if (m.bounces >= MAX_BOUNCES && m.status === "Active") m.status = "Suspended";
  }
  p.settledOn = d.businessDate;
}

export const mandateLabel = (d: DB, m: Mandate) => `${m.no} · ${memberName(d, m.memberId)}`;
