/* Group batch loans: one uniform loan request per active member of a group (`db.loanBatches`). */
import type { DB, Frequency, Group, InterestMethod, InterestModel } from "@/lib/types";
import { FREQ, addPeriod, memberOf, nextSeq } from "@/lib/engine";
import { PURPOSES, anyLoan, calcFull, requestsOf, type LoanRequest, type PricingInput, type ProductConfig } from "@/lib/domain/loan-requests";
import { FieldError } from "@/lib/domain/form-errors";
import { addDays, num, pd, uid } from "@/lib/utils";
import { datesInvalid, termsToLoan, type LoanTermsInput } from "./terms";

export interface GroupBatch {
  id: string;
  no: string;
  groupId: string;
  branchId: string;
  agentId: string;
  productId: string;
  reqIds: string[];
  remarks: string;
  sav: number;
  mor: number;
  createdBy: string;
  createdOn: string;
}

export type BatchStatus = "Empty" | "PendingReview" | "Rejected" | "Disbursed" | "Approved";
export const batchStatusLabel = (s: BatchStatus) => (s === "PendingReview" ? "Pending Review" : s);

export const batchesOf = (db: DB): GroupBatch[] => (db.loanBatches ?? []) as GroupBatch[];
export const batchRequests = (db: DB, b: GroupBatch): LoanRequest[] => b.reqIds.map((id) => anyLoan(db, id)).filter((x): x is LoanRequest => !!x);

export function batchStatus(db: DB, b: GroupBatch): BatchStatus {
  const rs = batchRequests(db, b);
  if (!rs.length) return "Empty";
  if (rs.some((r) => r.status === "Pending")) return "PendingReview";
  if (rs.every((r) => r.status === "Rejected")) return "Rejected";
  if (rs.every((r) => r.status === "Active" || r.status === "Closed")) return "Disbursed";
  return "Approved";
}

export const batchTotal = (db: DB, b: GroupBatch) => batchRequests(db, b).filter((r) => r.status !== "Rejected").reduce((a, r) => a + r.amount, 0);

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** First EMI date: the group's meeting day on or after the first period, or one period after disbursement. */
export function meetingFirst(gr: Group | undefined, disb: string, freq: Frequency): string {
  if (!gr || !gr.meetingDay || freq === "Monthly") return addPeriod(disb, freq, 1);
  let d = addDays(disb, FREQ[freq].days - 1);
  for (let i = 0; i < 14 && DAY_NAMES[pd(d).getUTCDay()] !== gr.meetingDay; i++) d = addDays(d, 1);
  return d;
}

export const activeMembers = (db: DB, gr: Group) => gr.memberIds.map((id) => memberOf(db, id)).filter((m): m is NonNullable<typeof m> => !!m && m.active);

/* ------------------------------------------------------------------ create */
export interface BatchForm {
  groupId: string; agentId: string; productId: string;
  amount: string; rate: string; method: InterestMethod; model: InterestModel; freq: Frequency; tenure: string; mor: string;
  pf: string; ins: string; gst: string; doc: string; sav: string;
  loanDate: string; disbDate: string; firstEmi: string; remarks: string;
}

export const batchPricing = (f: BatchForm): LoanTermsInput => ({
  amount: f.amount, rate: f.rate, freq: f.freq, tenure: f.tenure, method: f.method, model: f.model, pf: f.pf, ins: f.ins, gst: f.gst, doc: f.doc,
  disbDate: f.disbDate, firstEmi: f.firstEmi, loanDate: f.loanDate,
});

export const TERMS_LIMITS_MESSAGE = "Check the terms: amount up to 1,00,00,00,000, rate 0-120% and tenure up to 600";

/** Shared checks on amount, rate, tenure and dates; throws a message tied to a field. */
export function checkUniformTerms(db: DB, t: { amount: unknown; rate: unknown; tenure: unknown; loanDate: string; disbDate: string; firstEmi: string }) {
  if (!(num(t.amount) > 0)) throw new FieldError("amount", "Enter the loan amount");
  if (String(t.rate) === "") throw new FieldError("rate", "Enter the interest rate");
  if (!(num(t.tenure) >= 1)) throw new FieldError("tenure", "Enter the tenure");
  if (!t.disbDate || !t.firstEmi || !t.loanDate) throw new FieldError("disbDate", "Loan, disbursement and first EMI dates are required");
  if (t.firstEmi <= t.disbDate) throw new FieldError("firstEmi", "First EMI date must be after the disbursement date");
  if (datesInvalid(db, [t.disbDate, t.firstEmi, t.loanDate])) throw new FieldError("disbDate", "Enter valid loan, disbursement and first EMI dates");
  if (num(t.amount) > 1e9 || num(t.rate) < 0 || num(t.rate) > 120 || num(t.tenure) > 600) throw new FieldError("amount", TERMS_LIMITS_MESSAGE);
}

/** Validates the form and creates the batch with one Pending request per active member. Returns the batch and the number of requests. */
export function createGroupBatch(d: DB, f: BatchForm): { batch: GroupBatch; count: number } {
  const gr = d.groups.find((x) => x.id === f.groupId);
  if (!gr) throw new FieldError("groupId", "Select the group");
  if (!f.agentId) throw new FieldError("agentId", "Select the field agent");
  checkUniformTerms(d, f);
  if (num(f.sav) < 0 || num(f.mor) < 0) throw new FieldError("sav", "Savings and moratorium cannot be negative");
  if (d.policy.cgt && !gr.cgtDone) throw new FieldError("groupId", "CGT/GRT not completed for this group (see Accounting Policy)");
  const terms = batchPricing(f);
  const c = calcFull(d, terms);
  if (!c.schedule.length || c.net <= 0) throw new FieldError("amount", "Net disbursement must be positive – check terms and fees");
  const members = activeMembers(d, gr);
  if (!members.length) throw new FieldError("groupId", "The selected group has no active members");

  const prod = d.products.find((x) => x.id === f.productId) as ProductConfig | undefined;
  const batch: GroupBatch = {
    id: uid(), no: "GB-" + nextSeq(d, "gbatch", 4), groupId: gr.id, branchId: gr.branchId, agentId: f.agentId, productId: f.productId, reqIds: [],
    remarks: f.remarks, sav: num(f.sav), mor: num(f.mor), createdBy: d.user.name, createdOn: d.businessDate,
  };
  const reqs = (d.loanReqs ??= []) as LoanRequest[];
  for (const m of members) {
    const r = {
      id: uid(), no: `MFL-${f.loanDate.slice(0, 4)}-${nextSeq(d, "loan")}`, memberId: m.id, branchId: gr.branchId, groupId: gr.id, purpose: PURPOSES[0], agentId: f.agentId,
      productId: f.productId, schemeId: "", type: "Group", ...termsToLoan(d, terms), mor: batch.mor, preclosePct: prod?.preFine || 0, lockIn: prod?.lockIn || 0,
      savingsEmi: batch.sav, coIds: [], payMode: "Cash", mode: "Cash", accountId: "", ref: "", remarks: f.remarks, splits: [],
      status: "Pending", createdOn: d.businessDate, createdBy: d.user.name, batchId: batch.id,
    } as LoanRequest;
    reqs.push(r);
    batch.reqIds.push(r.id);
  }
  (d.loanBatches ??= []).push(batch);
  return { batch, count: members.length };
}

/* ---------------------------------------------------------------- batch detail */
export interface BatchTermsForm { amount: string; rate: string; tenure: string; pf: string; loanDate: string; disbDate: string; firstEmi: string; remarks: string }

export const batchTermsOf = (r: LoanRequest, b: GroupBatch): BatchTermsForm => ({
  amount: String(r.amount), rate: String(r.rate), tenure: String(r.tenure), pf: String(r.pfPct), loanDate: r.loanDate, disbDate: r.disbDate, firstEmi: r.firstEmi, remarks: b.remarks || "",
});

/** Pricing of an edited batch: frequency, method, model, insurance, GST and document charge stay as the batch was created. */
export const batchTermsPricing = (r: LoanRequest, t: BatchTermsForm): LoanTermsInput & PricingInput => ({
  amount: t.amount, rate: t.rate, freq: r.freq, tenure: t.tenure, method: r.method, model: r.model, pf: t.pf, ins: r.insPct, gst: r.gstPct, doc: r.docPct,
  disbDate: t.disbDate, firstEmi: t.firstEmi, loanDate: t.loanDate,
});

export function checkBatchTerms(db: DB, r: LoanRequest, t: BatchTermsForm): string | null {
  if (!(num(t.amount) > 0) || !(num(t.tenure) >= 1) || t.rate === "") return "Amount, rate and tenure are required";
  if (!t.disbDate || !t.firstEmi || !t.loanDate) return "All dates are required";
  if (t.firstEmi <= t.disbDate) return "First EMI date must be after the disbursement date";
  return calcFull(db, batchTermsPricing(r, t)).net <= 0 ? "Net disbursement must be positive" : null;
}

const pendingOf = (d: DB, b: GroupBatch) => requestsOf(d).filter((r) => b.reqIds.includes(r.id) && r.status === "Pending");
function batchOf(d: DB, id: string): GroupBatch {
  const b = (d.loanBatches ?? []).find((x: GroupBatch) => x.id === id);
  if (!b) throw new Error("Batch not found");
  return b;
}

/** Re-applies the edited terms to every still-pending member loan. */
export function saveBatchTerms(d: DB, id: string, t: BatchTermsForm): number {
  const b = batchOf(d, id);
  const pending = pendingOf(d, b);
  if (!pending.length) throw new Error("Only pending batches can be edited");
  const r0 = pending[0];
  const bad = checkBatchTerms(d, r0, t);
  if (bad) throw new Error(bad);
  const terms = batchTermsPricing(r0, t);
  pending.forEach((r) => Object.assign(r, termsToLoan(d, terms), { remarks: t.remarks }));
  b.remarks = t.remarks;
  return batchRequests(d, b).length;
}

export function approveBatch(d: DB, id: string, remark: string): number {
  const pending = pendingOf(d, batchOf(d, id));
  if (!pending.length) throw new Error("This batch has nothing pending approval");
  pending.forEach((r) => Object.assign(r, { status: "Approved", approvedBy: d.user.name, approvedOn: d.businessDate, approvalRemark: remark }));
  return pending.length;
}

export function rejectBatch(d: DB, id: string, reason: string) {
  const pending = pendingOf(d, batchOf(d, id));
  const why = reason.trim();
  if (!why) throw new Error("Enter a reason");
  if (!pending.length) throw new Error("This batch has nothing pending approval");
  pending.forEach((r) => Object.assign(r, { status: "Rejected", rejectReason: why, rejectedBy: d.user.name }));
}
