/* MFI loan requests: pricing, validation, the approval workflow and disbursement.
   A new loan is first a *request* (`db.loanReqs`: Pending -> Approved | Rejected). Disbursing an approved request moves it
   into `db.loans` as an Active loan and posts the net amount through `addTxn`. Direct disbursement does all of that at once.
   Mutating functions take a *draft* (use inside store.update) and throw Error with a user-readable message;
   read-only functions take a `DB` (a draft works as well). */
import { requirePerm } from "../permissions";
import { backDateProblem } from "./policy-rules";
import type { DB, Frequency, InterestMethod, InterestModel, Loan, Member, Product, Scheme } from "../types";
import { acctBal, accountOf, addPeriod, addTxn, calcLoan, memberOf, memberName, nextSeq, type LoanQuote, type LoanTerms } from "../engine";
import { MIN_BUREAU_SCORE } from "./identity";
import { addDays, dshow, inr, inr2, isIso, money, num, pd, uid } from "../utils";
import { settleLoan } from "./loan-ops";

/* ------------------------------------------------------------------- types */
export type RequestStatus = "Pending" | "Approved" | "Rejected";
export type LendingMode = "Individual" | "Group";
export type SetupMode = "Predefined" | "Custom";
export const PAYMENT_MODES = ["Cash", "Bank", "NEFT", "UPI", "Cheque"] as const;
export const PURPOSES = ["Income Generation Loan (IGL)", "Agriculture", "Livestock", "Small Business", "Education", "Home Improvement", "Medical", "Personal needs", "Business expansion"];
/** Individual loans assessed on the borrower's income: the monthly repayments must stay within this share of it. */
export const MAX_FOIR = 0.5;
export type LoanCategory = "" | "Personal" | "Business";
/** Instalments per month for each frequency (to compare an EMI with monthly income). */
export const monthlyFactor = (f: Frequency) => (f === "Weekly" ? 52 / 12 : f === "Fortnightly" ? 26 / 12 : 1);
export const LIVE_STATUSES = ["Active", "Pending", "Approved"];

/** One row of a custom (product-defined) repayment schedule; `offset` counts periods from the first EMI date. */
export interface CustomRow { offset: number; principal: number; interest: number }

export interface SplitLine { mode: string; accountId: string; amount: number; ref: string }
/** Split line as typed in a form (amount may still be text). */
export interface SplitDraft { mode: string; accountId: string; amount: number | string; ref: string }

/** A loan that has not been disbursed yet, or that was rejected. Same field names as a loan, plus workflow data. */
export interface LoanRequest extends Loan {
  /** Personal or Business loan: assessed on income. */
  category?: LoanCategory;
  /** Business name (Business) or employer / occupation (Personal). */
  bizName?: string;
  monthlyIncome?: number;
  otherEmi?: number;
  schemeId?: string;
  mor?: number;
  docPct?: number;
  doc?: number;
  grossNet?: number;
  customSched?: boolean;
  preclosePct?: number;
  lockIn?: number;
  propOffered?: string;
  savingsEmi?: number;
  coIds?: string[];
  co?: string;
  payMode?: string;
  ref?: string;
  splits?: SplitLine[];
  createdOn?: string;
  createdBy?: string;
  approvedBy?: string;
  approvedOn?: string;
  rejectReason?: string;
  rejectedBy?: string;
  disbursedOn?: string;
  disbBatch?: string;
  /** Top-up: id of the loan this one replaces. */
  topupOf?: string;
  /** Group batch this request belongs to. */
  batchId?: string;
}

/** Product with the optional fields the loan screens know about (`Product` allows extra fields). */
export interface ProductConfig extends Product {
  desc?: string;
  docPct?: number;
  sched?: CustomRow[] | null;
  preFine?: number;
  lockIn?: number;
}

export type SchemeEligibility = "Both (JLG & SHG)" | "JLG Only" | "SHG Only" | "Individual";
export type FeeType = "% of Loan" | "₹ Fixed";

/** Scheme with every field filled in (a seed scheme only names a product; its limits come from that product). */
export interface SchemeConfig extends Scheme {
  desc: string;
  cat: string;
  groups: SchemeEligibility | string;
  rate: number;
  calc: InterestMethod;
  freq: Frequency;
  mor: number;
  minTen: number;
  maxTen: number;
  minAmt: number;
  /** Empty string = no upper limit. */
  maxAmt: number | "";
  pf: number; pfT: string;
  ins: number; insT: string;
  doc: number; docT: string;
  gst: number;
  pen: number; penU: string;
  grace: number;
  maxConc: number;
  pre: number;
  lock: number;
  adv: boolean;
  r78: boolean;
  mgr: boolean;
  pmmy: boolean;
  active: boolean;
}

const SCHEME_DEFAULTS = {
  desc: "", cat: "General", groups: "Both (JLG & SHG)", rate: 0, calc: "Reducing", freq: "Monthly", mor: 0, minTen: 1, maxTen: 60, minAmt: 0, maxAmt: "",
  pf: 0, pfT: "% of Loan", ins: 0, insT: "% of Loan", doc: 0, docT: "% of Loan", gst: 0, pen: 0, penU: "%", grace: 0, maxConc: 2, pre: 0, lock: 0,
  adv: false, r78: false, mgr: false, pmmy: false, active: true,
} as const;

export function schemeConfig(db: DB, s: Scheme): SchemeConfig {
  const base: Record<string, unknown> = { ...SCHEME_DEFAULTS };
  const pr = s.product ? (db.products.find((x) => x.id === s.product) as ProductConfig | undefined) : undefined;
  if (pr && s.rate == null) {
    Object.assign(base, {
      rate: pr.rate, calc: pr.method === "Flat" ? "Flat" : "Reducing", freq: pr.freq, pf: pr.pf, ins: pr.ins, gst: pr.gst,
      minTen: pr.tenure, maxTen: pr.tenure, minAmt: pr.amount, maxAmt: pr.amount, adv: pr.model === "Cut", desc: s.note || "",
    });
  }
  return { ...base, ...s } as SchemeConfig;
}

/** Percentage equivalent of a fee entered either as a percentage or as a fixed amount. */
export const feePct = (type: string | undefined, val: unknown, amount: unknown) =>
  /Percent|% of/.test(type || "") ? num(val) : num(amount) ? (num(val) / num(amount)) * 100 : 0;

/* ---------------------------------------------------------------- pricing */
export interface PricingInput extends LoanTerms {
  /** Document charge, % of the loan. */
  doc?: unknown;
  /** Custom schedule replacing the computed one. */
  sched?: CustomRow[] | null;
}
export interface FullQuote extends LoanQuote { doc: number }

/** `calcLoan` plus the document charge and optional custom schedules. */
export function calcFull(db: DB, p: PricingInput): FullQuote {
  const amount = num(p.amount);
  let c: LoanQuote;
  if (p.sched && p.sched.length && amount) {
    const freq: Frequency = p.freq || "Weekly";
    const disb = p.disbDate || db.businessDate;
    const first = p.firstEmi || addPeriod(disb, freq, 1);
    const schedule = p.sched.map((r, i) => {
      const principal = money(num(r.principal));
      const interest = money(num(r.interest));
      return { n: i + 1, due: addPeriod(first, freq, num(r.offset)), principal, interest, paidP: 0, paidI: 0, total: principal + interest };
    });
    const pf = money((amount * num(p.pf)) / 100);
    const ins = money((amount * num(p.ins)) / 100);
    const gst = money((pf * num(p.gst)) / 100);
    c = {
      schedule, emi: schedule[0] ? schedule[0].total : 0, totalInt: schedule.reduce((a, s) => a + s.interest, 0), pf, ins, gst, advInt: 0, net: 0,
      totalPayable: schedule.reduce((a, s) => a + s.total, 0),
    };
  } else c = calcLoan(db, p);
  const doc = money((amount * num(p.doc)) / 100);
  return { ...c, doc, net: amount ? amount - c.pf - c.ins - c.gst - c.advInt - doc : 0 };
}

/** Pricing inputs of a product, as pre-filled in the new-loan form and shown in product lists. */
export const productPricing = (db: DB, p: ProductConfig): PricingInput => ({
  amount: p.amount, rate: p.rate, freq: p.freq, tenure: p.tenure, method: p.method, model: p.model, pf: p.pf, ins: p.ins, gst: p.gst,
  doc: p.docPct || 0, sched: p.sched, disbDate: db.businessDate,
});

/** Loan fields derived from the terms (schedule, EMI, fees, net disbursement). */
function termsToLoan(db: DB, t: PricingInput & { loanDate?: string; disbDate: string }) {
  const c = calcFull(db, t);
  return {
    amount: num(t.amount), rate: num(t.rate), freq: t.freq as Frequency, tenure: Math.round(num(t.tenure)), method: t.method as InterestMethod, model: t.model as InterestModel,
    pfPct: num(t.pf), insPct: num(t.ins), gstPct: num(t.gst), docPct: num(t.doc), loanDate: t.loanDate || t.disbDate, disbDate: t.disbDate,
    firstEmi: t.firstEmi || c.schedule[0].due, netDisb: c.net, grossNet: c.net, totalInterest: c.totalInt, emi: c.emi, pf: c.pf, ins: c.ins, gst: c.gst,
    doc: c.doc, advInt: c.advInt, schedule: c.schedule, customSched: t.sched ? true : undefined,
  };
}

/** First EMI date suggested for a disbursement date, frequency and moratorium (in months). */
export function defaultFirstEmi(disbDate: string, freq: Frequency, moratoriumMonths: unknown): string {
  if (!isIso(disbDate)) return "";
  const d = pd(disbDate);
  d.setUTCMonth(d.getUTCMonth() + Math.round(num(moratoriumMonths)));
  return addPeriod(d.toISOString().slice(0, 10), freq, 1);
}

/* -------------------------------------------------------------- the draft */
/** Everything the new-loan form collects. Numbers may be text while the user types. */
export interface LoanDraft {
  category: LoanCategory;
  bizName: string;
  monthlyIncome: number | string;
  otherEmi: number | string;
  memberId: string;
  branchId: string;
  type: LendingMode;
  groupId: string;
  purpose: string;
  agentId: string;
  setup: SetupMode;
  productId: string;
  schemeId: string;
  propOffered: string;
  savingsEmi: number | string;
  coIds: string[];
  loanDate: string;
  disbDate: string;
  firstEmi: string;
  amount: number | string;
  rate: number | string;
  method: InterestMethod;
  freq: Frequency;
  tenure: number | string;
  model: InterestModel;
  mor: number | string;
  pf: number | string;
  ins: number | string;
  doc: number | string;
  gst: number | string;
  pre: number | string;
  lock: number | string;
  sched: CustomRow[] | null;
  payMode: string;
  accountId: string;
  ref: string;
  remarks: string;
  useSplit: boolean;
  splits: SplitDraft[];
}

export type IssueField =
  | "memberId" | "branchId" | "amount" | "rate" | "tenure" | "loanDate" | "disbDate" | "firstEmi" | "pct" | "mor" | "groupId"
  | "schemeId" | "productId" | "splits" | "accountId" | "general";
export interface LoanIssue { field: IssueField; message: string }

const issue = (field: IssueField, message: string): LoanIssue => ({ field, message });

export const accountKindsFor = (mode: string) => (mode === "Cash" ? ["Cash", "Petty"] : ["Bank"]);

export const draftPricing = (d: LoanDraft): PricingInput & { loanDate: string; disbDate: string } => ({
  amount: d.amount, rate: d.rate, freq: d.freq, tenure: d.tenure, method: d.method, model: d.model, pf: d.pf, ins: d.ins, gst: d.gst, doc: d.doc,
  disbDate: d.disbDate, firstEmi: d.firstEmi, sched: d.sched, loanDate: d.loanDate,
});

/* ------------------------------------------------------------ collections */
export const requestsOf = (db: DB): LoanRequest[] => (db.loanReqs ?? []) as LoanRequest[];
const requestsDraft = (d: DB): LoanRequest[] => (d.loanReqs ??= []) as LoanRequest[];
/** Disbursed loans followed by pending / approved / rejected requests. */
export const allLoans = (db: DB): LoanRequest[] => [...(db.loans as LoanRequest[]), ...requestsOf(db)];
export const anyLoan = (db: DB, id: string): LoanRequest | undefined => allLoans(db).find((l) => l.id === id);
/** True for a request that has not become a loan (pending, approved or rejected). */
export const isRequest = (db: DB, l: { id: string }) => !db.loans.some((x) => x.id === l.id);
export const memberLoans = (db: DB, memberId: string) => allLoans(db).filter((l) => l.memberId === memberId);
export const isKycVerified = (m?: Member) => !!m && m.kyc === "Verified";

/** True when the member already holds a live loan with the same amount and disbursement date. */
export const findDuplicateLoan = (db: DB, d: Pick<LoanDraft, "memberId" | "amount" | "disbDate">, excludeId?: string) =>
  allLoans(db).some((l) => l.memberId === d.memberId && LIVE_STATUSES.includes(l.status) && l.amount === num(d.amount) && l.disbDate === d.disbDate && l.id !== excludeId);

/* ------------------------------------------------------------ validation */
/** Scheme eligibility and limits. Returns the first problem, or null. */
export function checkSchemeLimits(db: DB, scheme: Scheme, d: Pick<LoanDraft, "memberId" | "amount" | "tenure" | "type">, excludeId?: string): string | null {
  const X = schemeConfig(db, scheme);
  const amt = num(d.amount);
  const range = `${inr(X.minAmt)} – ${X.maxAmt === "" ? "no limit" : inr(X.maxAmt)}`;
  if (amt < num(X.minAmt) || (X.maxAmt !== "" && amt > num(X.maxAmt))) return `Loan amount must be within ${range} for scheme ${X.name}`;
  if (num(d.tenure) < X.minTen || num(d.tenure) > X.maxTen) return `Tenure must be between ${X.minTen} and ${X.maxTen} for scheme ${X.name}`;
  if (X.groups === "Individual" && d.type === "Group") return `Scheme ${X.name} is for individual lending only`;
  if (/Only/.test(X.groups) && d.type !== "Group") return `Scheme ${X.name} is for ${X.groups.replace(" Only", "")} groups only`;
  const held = allLoans(db).filter((l) => l.memberId === d.memberId && l.schemeId === scheme.id && LIVE_STATUSES.includes(l.status) && l.id !== excludeId).length;
  if (held >= X.maxConc) return `Member already has ${X.maxConc} concurrent loan(s) under scheme ${X.name}`;
  return null;
}

/** Validates the draft. `direct` = the loan will be disbursed immediately (an account is then required). Returns the first problem, or null. */
export function validateLoanTerms(db: DB, d: LoanDraft, o: { direct: boolean; editingId?: string }): LoanIssue | null {
  const m = memberOf(db, d.memberId);
  if (!m) return issue("memberId", "Select the primary borrower");
  if (!d.branchId) return issue("branchId", "Select the branch");
  if (m.bureau && m.bureau.score < MIN_BUREAU_SCORE) return issue("memberId", `The credit score ${m.bureau.score} (${m.bureau.bureau}, ${dshow(m.bureau.date)}) is below the minimum ${MIN_BUREAU_SCORE}`);
  const amount = num(d.amount);
  if (!(amount > 0)) return issue("amount", "Enter the loan amount");
  if (String(d.rate).trim() === "" || num(d.rate) < 0) return issue("rate", "Enter the interest rate");
  if (!(num(d.tenure) >= 1)) return issue("tenure", "Enter the tenure");
  if (!d.disbDate || !d.firstEmi || !d.loanDate) return issue("disbDate", "Loan, disbursement and first EMI dates are required");
  if (d.firstEmi <= d.disbDate) return issue("firstEmi", "First EMI date must be after the disbursement date");
  const limit = addDays(db.businessDate, 730);
  if ([d.disbDate, d.firstEmi, d.loanDate].some((x) => !isIso(x) || x < "2000-01-01" || x > limit))
    return issue("disbDate", "Enter valid loan, disbursement and first EMI dates");
  if (!o.editingId) {
    const b1 = backDateProblem(db, d.loanDate, "Loan date");
    if (b1) return issue("loanDate", b1);
    const b2 = backDateProblem(db, d.disbDate, "Disbursement date");
    if (b2) return issue("disbDate", b2);
  }
  if (amount > 1e9) return issue("amount", "Loan amount is too large (maximum 1,00,00,00,000)");
  if (num(d.rate) > 120) return issue("rate", "Interest rate cannot exceed 120% per year");
  if (num(d.tenure) > 600) return issue("tenure", "Tenure cannot exceed 600 instalments");
  if ([d.pf, d.ins, d.doc, d.gst, d.pre].some((v) => num(v) < 0 || num(v) > 100)) return issue("pct", "Fee, insurance, GST and pre-closure percentages must be between 0 and 100");
  if ([num(d.mor), num(d.lock)].some((v) => v < 0 || v > 120)) return issue("mor", "Moratorium and lock-in must be between 0 and 120");
  const c = calcFull(db, draftPricing(d));
  if (!c.schedule.length) return issue("amount", "Enter loan amount, rate and tenure");
  if (c.net <= 0) return issue("amount", "Net disbursement must be positive – check fees / advance interest");

  if (d.category) {
    if (d.type === "Group") return issue("general", `${d.category} loans are for individual borrowers`);
    if (!d.bizName.trim()) return issue("general", d.category === "Business" ? "Enter the business name" : "Enter the occupation or employer");
    if (!(num(d.monthlyIncome) > 0)) return issue("general", d.category === "Business" ? "Enter the monthly business income" : "Enter the monthly income");
    const monthlyEmi = c.emi * monthlyFactor(d.freq);
    const burden = monthlyEmi + Math.max(0, num(d.otherEmi));
    if (burden > num(d.monthlyIncome) * MAX_FOIR + 0.5)
      return issue("amount", `Repayments of ${inr(burden)} a month are more than ${MAX_FOIR * 100}% of the income ${inr(num(d.monthlyIncome))}. Lower the amount or lengthen the tenure.`);
  }
  if (d.type === "Group") {
    const gr = db.groups.find((x) => x.id === d.groupId);
    if (!gr) return issue("groupId", "Select the group for a group loan");
    if (!gr.memberIds.includes(m.id)) return issue("groupId", "Borrower is not a member of the selected group");
    if (db.policy.cgt && !gr.cgtDone) return issue("groupId", "CGT/GRT not completed for this group (see Accounting Policy)");
  }
  const scheme = d.setup === "Custom" ? db.schemes.find((x) => x.id === d.schemeId) : undefined;
  if (scheme) {
    const msg = checkSchemeLimits(db, scheme, d, o.editingId);
    if (msg) return issue("schemeId", msg);
  }
  if (d.setup === "Predefined" && !d.productId) return issue("productId", "Select a loan product (or switch to Custom loan)");

  const lines = d.splits.filter((x) => num(x.amount) > 0 || x.accountId);
  if (d.useSplit) {
    if (!lines.length) return issue("splits", "Add at least one split line");
    if (lines.some((x) => !x.accountId)) return issue("splits", "Select an account on every split line");
    if (Math.abs(lines.reduce((a, x) => a + num(x.amount), 0) - c.net) > 0.5) return issue("splits", `Split lines must add up to the net disbursement ${inr2(c.net)}`);
  }
  if (o.direct && !d.useSplit && !d.accountId) return issue("accountId", "Select a cash / bank account");
  const acc = accountOf(db, d.accountId);
  if (!d.useSplit && acc && !accountKindsFor(d.payMode).includes(acc.kind)) return issue("accountId", `Payment mode ${d.payMode} needs a ${accountKindsFor(d.payMode).join("/")} account`);
  return null;
}

/* ------------------------------------------------------------- the request */
function buildRequest(d: DB, draft: LoanDraft, existing?: LoanRequest): LoanRequest {
  const lines = draft.useSplit ? draft.splits.filter((x) => num(x.amount) > 0 || x.accountId) : [];
  const acc = accountOf(d, draft.accountId);
  const coIds = draft.coIds.filter(Boolean);
  const fields = {
    category: draft.category, bizName: draft.category ? draft.bizName.trim() : "", monthlyIncome: draft.category ? num(draft.monthlyIncome) : 0, otherEmi: draft.category ? num(draft.otherEmi) : 0,
    id: existing?.id ?? uid(),
    memberId: draft.memberId, branchId: draft.branchId, groupId: draft.type === "Group" ? draft.groupId : "", purpose: draft.purpose, agentId: draft.agentId,
    productId: draft.setup === "Predefined" ? draft.productId : "", schemeId: draft.setup === "Custom" ? draft.schemeId : "", type: draft.type,
    ...termsToLoan(d, draftPricing(draft)),
    mor: num(draft.mor), preclosePct: num(draft.pre), lockIn: num(draft.lock), propOffered: draft.propOffered, savingsEmi: draft.savingsEmi ? num(draft.savingsEmi) : 0,
    coIds, payMode: draft.payMode, mode: acc ? acc.kind : "Cash", accountId: draft.useSplit ? "" : draft.accountId, ref: draft.ref, remarks: draft.remarks,
    splits: lines.map((x) => ({ mode: x.mode, accountId: x.accountId, amount: num(x.amount), ref: x.ref })),
    co: coIds[0] ?? "",
    status: existing?.status ?? "Pending", createdOn: existing?.createdOn ?? d.businessDate, createdBy: existing?.createdBy ?? d.user.name,
  };
  return Object.assign(existing ?? ({} as LoanRequest), fields);
}

const newLoanNo = (d: DB, loanDate: string) => `MFL-${loanDate.slice(0, 4)}-${nextSeq(d, "loan")}`;

/** Creates a Pending request (no money moves). */
export function createLoanRequest(d: DB, draft: LoanDraft): LoanRequest {
  requirePerm(d, "loan.create");
  const bad = validateLoanTerms(d, draft, { direct: false });
  if (bad) throw new Error(bad.message);
  const r = buildRequest(d, draft);
  r.no = newLoanNo(d, draft.loanDate);
  r.status = "Pending";
  requestsDraft(d).push(r);
  return r;
}

/** Replaces the terms of a Pending request. */
export function updateLoanRequest(d: DB, id: string, draft: LoanDraft): LoanRequest {
  requirePerm(d, "loan.create");
  const r = requestsDraft(d).find((x) => x.id === id);
  if (!r || r.status !== "Pending") throw new Error("Only pending loan requests can be edited.");
  const bad = validateLoanTerms(d, draft, { direct: false, editingId: id });
  if (bad) throw new Error(bad.message);
  return buildRequest(d, draft, r);
}

/** Creates the request, approves it and disburses it in one step (policy: approval switched off). */
export function createLoanDirect(d: DB, draft: LoanDraft): Loan {
  requirePerm(d, "loan.create");
  requirePerm(d, "loan.disburse");
  if (d.policy.requireApproval) throw new Error("Company policy requires approval before disbursement: submit this loan for approval instead");
  const bad = validateLoanTerms(d, draft, { direct: true });
  if (bad) throw new Error(bad.message);
  const r = buildRequest(d, draft);
  const lines = planDisbursement(d, r);
  checkBalances(d, lines);
  r.no = newLoanNo(d, draft.loanDate);
  r.status = "Approved";
  r.approvedBy = d.user.name;
  r.approvedOn = d.businessDate;
  return executeDisbursement(d, r, lines);
}

export function approveRequest(d: DB, id: string): LoanRequest {
  requirePerm(d, "loan.approve");
  const r = requestsDraft(d).find((x) => x.id === id);
  if (!r) throw new Error("Loan request not found");
  if (r.status !== "Pending") throw new Error("Only a pending request can be approved");
  r.status = "Approved";
  r.approvedBy = d.user.name;
  r.approvedOn = d.businessDate;
  return r;
}

export function rejectRequest(d: DB, id: string, reason: string): LoanRequest {
  requirePerm(d, "loan.approve");
  const r = requestsDraft(d).find((x) => x.id === id);
  if (!r) throw new Error("Loan request not found");
  if (r.status !== "Pending") throw new Error("Only a pending request can be rejected");
  const why = reason.trim();
  if (!why) throw new Error("Enter a reason for rejection");
  r.status = "Rejected";
  r.rejectReason = why;
  r.rejectedBy = d.user.name;
  return r;
}

/* ------------------------------------------------------------ disbursement */
export interface DisbursementLine { accountId: string; amount: number; mode?: string; ref?: string }
export interface DisburseOptions { accountId?: string; mode?: string; ref?: string; batchRef?: string }

/** Fees and advance interest held back at disbursement: posted as their own income entries. */
export const MFI_FEES = [
  ["MFI Processing Fee", "pf"],
  ["MFI Insurance Fee", "ins"],
  ["MFI GST on Fee", "gst"],
  ["MFI Advance Interest", "advInt"],
] as const;
export const MFI_FEE_TYPES: readonly string[] = MFI_FEES.map(([t]) => t);

const grossOf = (r: LoanRequest) => (r.grossNet != null ? r.grossNet : r.netDisb);

/** The account lines the net amount will be paid from: an account chosen now, else the request's split, else its own account. */
export function planDisbursement(db: DB, r: LoanRequest, o: Pick<DisburseOptions, "accountId" | "mode" | "ref"> = {}): DisbursementLine[] {
  const gross = grossOf(r);
  let lines: DisbursementLine[];
  if (o.accountId) lines = [{ accountId: o.accountId, amount: gross, mode: o.mode, ref: o.ref }];
  else if (r.splits && r.splits.length && !r.topupOf) lines = r.splits.map((x) => ({ ...x, amount: num(x.amount) }));
  else if (r.accountId) lines = [{ accountId: r.accountId, amount: gross, mode: r.payMode, ref: r.ref }];
  else throw new Error(`Select the cash / bank account to disburse ${r.no || "the loan"} from`);
  lines.forEach((x) => {
    if (!accountOf(db, x.accountId)) throw new Error("Select a valid cash / bank account for every disbursement line");
  });
  if (Math.abs(lines.reduce((a, x) => a + x.amount, 0) - gross) > 0.5) throw new Error("Split lines must add up to the net disbursement " + inr2(gross));
  return lines;
}

/** Every account must hold enough for all the lines drawn from it. */
export function checkBalances(db: DB, lines: DisbursementLine[]) {
  const need: Record<string, number> = {};
  lines.forEach((x) => (need[x.accountId] = (need[x.accountId] || 0) + x.amount));
  for (const id of Object.keys(need)) {
    const bal = acctBal(db, id);
    if (bal < need[id] - 0.001) throw new Error(`Insufficient balance in ${accountOf(db, id)?.name} (${inr2(bal)}) for ${inr2(need[id])}`);
  }
}

/** Turns an approved request into an Active loan and posts the disbursement entries (and the settlement of a top-up's old loan). */
export function executeDisbursement(d: DB, r: LoanRequest, lines: DisbursementLine[], batchRef = ""): Loan {
  requirePerm(d, "loan.disburse");
  if (d.loans.some((x) => x.id === r.id || x.no === r.no)) throw new Error(`${r.no} has already been disbursed`);
  if (r.status !== "Approved") throw new Error("Only an approved request can be disbursed");
  if (lines.some((x) => !(x.amount > 0))) throw new Error("Disbursement amount must be greater than zero");
  const reqs = requestsDraft(d);
  const at = reqs.findIndex((x) => x.id === r.id);
  if (at >= 0) reqs.splice(at, 1);
  r.status = "Active";
  r.disbursedOn = d.businessDate;
  r.disbBatch = batchRef;
  r.accountId = lines[0].accountId;
  r.mode = accountOf(d, lines[0].accountId)!.kind;
  d.loans.push(r);
  const loan = r;
  // The member receives the net amount, but the books show the full amount going out and each fee coming back in as income.
  const fees = MFI_FEES.map(([type, key]) => [type, num(loan[key])] as const).filter(([, v]) => v > 0);
  const feeTotal = fees.reduce((a, [, v]) => a + v, 0);
  lines.forEach((x, i) =>
    addTxn(d, {
      date: loan.disbDate, accountId: x.accountId, dir: "out", amount: x.amount + (i === 0 ? feeTotal : 0), type: "MFI Disbursement", ref: loan.no,
      narration: `${loan.no} ${memberName(d, loan.memberId)}${batchRef ? " · " + batchRef : ""}`,
    }),
  );
  fees.forEach(([type, v]) => addTxn(d, { date: loan.disbDate, accountId: lines[0].accountId, dir: "in", amount: v, type, ref: loan.no, narration: `${type} ${loan.no}` }));
  if (loan.topupOf) {
    const old = d.loans.find((x) => x.id === loan.topupOf);
    if (old && old.status === "Active") {
      const pay = settleLoan(d, old, 0, lines[0].accountId, { type: "TopUp", label: "Top-up settlement " });
      loan.settle = pay.total;
      loan.netDisb = grossOf(loan) - pay.total;
      (d.topups ??= []).push({ id: uid(), date: d.businessDate, oldId: old.id, newId: loan.id, memberId: loan.memberId, settled: pay.total, amount: loan.amount, net: loan.netDisb });
    }
  }
  return loan;
}

/** Disburses one approved request. */
export function disburseRequest(d: DB, id: string, o: DisburseOptions = {}): Loan {
  const r = requestsDraft(d).find((x) => x.id === id);
  if (!r) throw new Error("Loan request not found");
  const lines = planDisbursement(d, r, o);
  checkBalances(d, lines);
  return executeDisbursement(d, r, lines, o.batchRef);
}

/* -------------------------------------------------------- bulk disbursement */
export const BULK_MODES = ["NEFT", "Cash", "UPI", "RTGS", "IMPS", "Cheque"] as const;
export const nextBulkRef = (db: DB) => `BULK-${db.businessDate.replace(/-/g, "")}-${String((db.seq.bulk || 0) + 1).padStart(3, "0")}`;

export interface BulkPlan {
  items: { request: LoanRequest; lines: DisbursementLine[] }[];
  sanctioned: number;
  cashOut: number;
  batchRef: string;
}

/** Checks KYC, account kind and balances for a bulk run without changing anything. */
export function planBulkDisbursement(db: DB, ids: string[], o: { accountId?: string; mode?: string; ref?: string }): BulkPlan {
  const reqs = requestsOf(db).filter((r) => r.status === "Approved" && ids.includes(r.id));
  if (!reqs.length) throw new Error("Select at least one approved loan to disburse");
  const bad = reqs.find((r) => !isKycVerified(memberOf(db, r.memberId)));
  if (bad) throw new Error(`KYC not verified for ${memberName(db, bad.memberId)} — review KYC first`);
  const mode = o.mode || "NEFT";
  const acc = o.accountId ? accountOf(db, o.accountId) : undefined;
  if (acc && !accountKindsFor(mode === "Cash" ? "Cash" : "Bank").includes(acc.kind)) throw new Error(`Payment mode ${mode} needs a ${mode === "Cash" ? "Cash" : "Bank"} account`);
  const items = reqs.map((request) => ({ request, lines: planDisbursement(db, request, o.accountId ? { accountId: o.accountId, mode, ref: o.ref } : {}) }));
  checkBalances(db, items.flatMap((x) => x.lines));
  return {
    items,
    sanctioned: reqs.reduce((a, r) => a + r.amount, 0),
    cashOut: items.reduce((a, x) => a + x.lines.reduce((s, l) => s + l.amount, 0), 0),
    batchRef: (o.ref || "").trim() || nextBulkRef(db),
  };
}

/** Disburses the selected approved requests together under one batch reference. */
export function bulkDisburse(d: DB, ids: string[], o: { accountId?: string; mode?: string; ref?: string }): BulkPlan {
  const plan = planBulkDisbursement(d, ids, o);
  if (!(o.ref || "").trim()) d.seq.bulk = (d.seq.bulk || 0) + 1;
  plan.items.forEach((x) => executeDisbursement(d, requestsDraft(d).find((r) => r.id === x.request.id)!, x.lines, plan.batchRef));
  return plan;
}

/* ---------------------------------------------------------------- KYC */
export interface KycMember extends Member {
  kycDocs?: Record<string, string>;
  aadhaarFull?: string;
}
