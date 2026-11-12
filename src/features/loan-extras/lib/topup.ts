/* Top-up: a Pending request for a larger loan that settles an existing one when it is disbursed. */
import type { DB, Frequency, InterestMethod } from "@/lib/types";
import { calcFull, requestsOf, type FullQuote, type LoanRequest } from "@/lib/domain/loan-requests";
import { foreclosureQuote } from "@/lib/domain/loan-ops";
import { nextSeq } from "@/lib/engine";
import { FieldError } from "@/lib/domain/form-errors";
import { inr2, num, uid } from "@/lib/utils";
import { checkUniformTerms } from "./batch";
import { termsToLoan, type LoanTermsInput } from "./terms";

export interface TopupForm {
  loanId: string; amount: string; rate: string; tenure: string; freq: Frequency; method: InterestMethod;
  pf: string; ins: string; doc: string; disbDate: string; firstEmi: string;
}

export interface TopupRecord { id: string; date: string; oldId: string; newId: string; memberId: string; settled: number; amount: number; net: number }
export const topupsOf = (db: DB): TopupRecord[] => (db.topups ?? []) as TopupRecord[];

export const topupPricing = (f: TopupForm): LoanTermsInput => ({
  amount: f.amount, rate: f.rate, freq: f.freq, tenure: f.tenure, method: f.method, model: "Standard", pf: f.pf, ins: f.ins, gst: 0, doc: f.doc,
  disbDate: f.disbDate, firstEmi: f.firstEmi, loanDate: f.disbDate,
});

export interface TopupQuote extends FullQuote { settle: number; cash: number }

/** What the old loan costs to close today and what is left for the member. */
export function topupQuote(db: DB, f: TopupForm): TopupQuote {
  const old = db.loans.find((x) => x.id === f.loanId);
  const settle = old ? foreclosureQuote(db, old, 0).total : 0;
  const c = calcFull(db, topupPricing(f));
  return { ...c, settle, cash: c.net - settle };
}

/** The new terms suggested when a loan is chosen: the old terms and an amount 50% above, rounded up to 1,000. */
export function suggestTopup(db: DB, loanId: string, base: TopupForm): TopupForm {
  const o = db.loans.find((x) => x.id === loanId);
  if (!o) return { ...base, loanId };
  return {
    ...base, loanId, rate: String(o.rate), tenure: String(o.tenure), freq: o.freq, method: o.method, pf: String(o.pfPct), ins: String(o.insPct),
    doc: String(o.docPct ?? 0), amount: String(Math.ceil((o.amount * 1.5) / 1000) * 1000),
  };
}

export function createTopup(d: DB, f: TopupForm): LoanRequest {
  const old = d.loans.find((x) => x.id === f.loanId);
  if (!old || old.status !== "Active") throw new FieldError("loanId", "Select an active loan to top up");
  if (requestsOf(d).some((r) => r.topupOf === old.id && (r.status === "Pending" || r.status === "Approved"))) throw new FieldError("loanId", "A top-up request is already open for this loan");
  if (!(num(f.amount) > 0) || f.rate === "" || !(num(f.tenure) >= 1)) throw new FieldError("amount", "Enter the new amount, rate and tenure");
  checkUniformTerms(d, { ...f, loanDate: f.disbDate });
  if (["pf", "ins", "doc"].some((k) => num(f[k as "pf"]) < 0 || num(f[k as "pf"]) > 100)) throw new FieldError("pf", "Fee and insurance percentages must be between 0 and 100");
  const q = topupQuote(d, f);
  if (num(f.amount) <= q.settle) throw new FieldError("amount", `Top-up amount must exceed the settlement of the existing loan (${inr2(q.settle)})`);
  if (q.cash <= 0) throw new FieldError("amount", "Cash to member would not be positive – increase the top-up amount");
  const r = {
    id: uid(), no: `MFL-${f.disbDate.slice(0, 4)}-${nextSeq(d, "loan")}`, memberId: old.memberId, branchId: old.branchId, groupId: old.groupId, purpose: old.purpose, agentId: old.agentId,
    productId: "", schemeId: "", type: old.type, ...termsToLoan(d, topupPricing(f)), grossNet: q.net, netDisb: q.cash, mor: 0, preclosePct: Number(old.preclosePct ?? 0),
    lockIn: Number(old.lockIn ?? 0), savingsEmi: 0, coIds: Array.isArray(old.coIds) ? (old.coIds as string[]) : [], payMode: "Cash", mode: "Cash", accountId: d.accounts.find((a) => a.kind === "Cash" && a.active)?.id ?? "",
    ref: "", remarks: "Top-up of " + old.no, splits: [], status: "Pending", createdOn: d.businessDate, createdBy: d.user.name, topupOf: old.id,
  } as LoanRequest;
  (d.loanReqs ??= []).push(r);
  return r;
}
