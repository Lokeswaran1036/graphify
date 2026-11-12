/* Investors: people or firms who lend money to the company. Their capital comes in through the cash book,
   interest (simple, per year) is paid out, and the capital is repaid at maturity. */
import { requirePerm } from "../permissions";
import type { DB, Investment, Investor } from "../types";
import { accountOf, acctBal, addTxn, nextSeq } from "../engine";
import { addMonths } from "./deposits";
import { daysBetween, inr, money, num, uid } from "../utils";

export const investorsOf = (db: DB): Investor[] => db.investors ?? [];
export const investmentsOf = (db: DB): Investment[] => db.investments ?? [];

const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface InvestorInput { id?: string; name: string; mobile: string; pan: string; email: string; active: boolean }

export function saveInvestor(d: DB, i: InvestorInput): Investor {
  requirePerm(d, "finance.post");
  const name = i.name.trim();
  if (name.length < 2 || name.length > 60) throw new Error("Name must be 2 to 60 characters");
  const mobile = i.mobile.replace(/[\s-]/g, "");
  if (!/^\+?\d{10,13}$/.test(mobile)) throw new Error("Enter a valid mobile number (10 to 13 digits)");
  const pan = i.pan.trim().toUpperCase();
  if (pan && !PAN.test(pan)) throw new Error("PAN must look like ABCDE1234F");
  const email = i.email.trim();
  if (email && !EMAIL.test(email)) throw new Error("Enter a valid email address");
  const list = (d.investors ??= []);
  if (list.some((x) => x.id !== i.id && x.mobile === mobile)) throw new Error("Another investor has this mobile number");
  if (pan && list.some((x) => x.id !== i.id && x.pan === pan)) throw new Error("Another investor has this PAN");
  const at = list.findIndex((x) => x.id === i.id);
  if (at >= 0) {
    list[at] = { ...list[at], name, mobile, pan, email, active: i.active };
    return list[at];
  }
  const inv: Investor = { id: uid(), code: `INV-${nextSeq(d, "investor")}`, name, mobile, pan, email, active: i.active, createdOn: d.businessDate };
  list.push(inv);
  return inv;
}

export interface InvestmentInput { investorId: string; amount: number; rate: number; months: number; startDate: string; payout: "Monthly" | "At maturity"; accountId: string }

export function addInvestment(d: DB, i: InvestmentInput): Investment {
  requirePerm(d, "finance.post");
  const who = investorsOf(d).find((x) => x.id === i.investorId);
  if (!who || !who.active) throw new Error("Select an active investor");
  const amount = money(num(i.amount));
  if (!(amount >= 1000 && amount <= 1e9)) throw new Error("Amount must be between 1,000 and 1,00,00,00,000");
  const rate = num(i.rate);
  if (!(rate > 0 && rate <= 30)) throw new Error("Interest rate must be above 0 and at most 30%");
  const months = Math.round(num(i.months));
  if (!(months >= 1 && months <= 120)) throw new Error("Term must be 1 to 120 months");
  if (!i.startDate) throw new Error("Enter the start date");
  if (i.startDate > d.businessDate) throw new Error("The start date cannot be after the business date");
  if (!accountOf(d, i.accountId)) throw new Error("Select the account the money goes into");
  const inv: Investment = {
    id: uid(), no: `IV-${i.startDate.slice(0, 4)}-${nextSeq(d, "investment")}`, investorId: i.investorId, amount, rate, startDate: i.startDate, months,
    maturityDate: addMonths(i.startDate, months), payout: i.payout, accountId: i.accountId, status: "Active", interestPaid: [],
  };
  addTxn(d, { date: i.startDate, accountId: i.accountId, dir: "in", amount, type: "Investor Capital", ref: inv.no, narration: `${inv.no} ${who.name}` });
  (d.investments ??= []).push(inv);
  return inv;
}

/** Simple interest earned from the start to `date` (not beyond maturity). */
export function interestAccrued(inv: Investment, date: string): number {
  const end = date < inv.maturityDate ? date : inv.maturityDate;
  return money((inv.amount * inv.rate * Math.max(0, daysBetween(inv.startDate, end))) / 36500);
}
export const interestPaidTotal = (inv: Investment) => inv.interestPaid.reduce((s, p) => s + p.amount, 0);
export const interestDue = (inv: Investment, date: string) => Math.max(0, money(interestAccrued(inv, date) - interestPaidTotal(inv)));

const need = (d: DB, accountId: string, amount: number) => {
  const a = accountOf(d, accountId);
  if (!a) throw new Error("Select the account to pay from");
  if (acctBal(d, accountId) < amount) throw new Error(`Insufficient balance in ${a.name}: ${inr(acctBal(d, accountId))} available, ${inr(amount)} needed`);
};
const findInv = (d: DB, id: string) => {
  const inv = (d.investments ?? []).find((x) => x.id === id);
  if (!inv) throw new Error("Investment not found");
  if (inv.status !== "Active") throw new Error("This investment is already repaid");
  return inv;
};
const nameOf = (d: DB, inv: Investment) => investorsOf(d).find((x) => x.id === inv.investorId)?.name ?? "";

export function payInterest(d: DB, id: string, accountId: string): number {
  requirePerm(d, "finance.post");
  const inv = findInv(d, id);
  if (inv.payout === "At maturity" && d.businessDate < inv.maturityDate) throw new Error(`Interest on this investment is paid at maturity (${inv.maturityDate})`);
  const due = interestDue(inv, d.businessDate);
  if (!(due > 0)) throw new Error("No interest is due yet");
  need(d, accountId, due);
  addTxn(d, { accountId, dir: "out", amount: due, type: "Investor Interest Paid", ref: inv.no, narration: `${inv.no} interest ${nameOf(d, inv)}` });
  inv.interestPaid.push({ date: d.businessDate, amount: due });
  return due;
}

/** Pays the capital back (at or after maturity) together with any interest still due. */
export function repayInvestment(d: DB, id: string, accountId: string) {
  requirePerm(d, "finance.post");
  const inv = findInv(d, id);
  if (d.businessDate < inv.maturityDate) throw new Error(`This investment matures on ${inv.maturityDate}: it cannot be repaid earlier`);
  const due = interestDue(inv, d.businessDate);
  need(d, accountId, inv.amount + due);
  if (due > 0) {
    addTxn(d, { accountId, dir: "out", amount: due, type: "Investor Interest Paid", ref: inv.no, narration: `${inv.no} interest ${nameOf(d, inv)}` });
    inv.interestPaid.push({ date: d.businessDate, amount: due });
  }
  addTxn(d, { accountId, dir: "out", amount: inv.amount, type: "Investor Capital Repaid", ref: inv.no, narration: `${inv.no} capital ${nameOf(d, inv)}` });
  inv.status = "Repaid";
  inv.repaidOn = d.businessDate;
}
