/* eslint-disable @typescript-eslint/no-explicit-any -- feature modules keep their own typed collections on the shared DB; the core stays loosely typed on purpose */
/* Domain model. The shape mirrors the data of the original application so saved data keeps working.
   Module-specific collections that are created on demand are typed loosely here and refined in each feature folder. */

export type Frequency = "Weekly" | "Fortnightly" | "Monthly";
export type InterestMethod = "Flat" | "Reducing";
export type InterestModel = "Standard" | "Cut" | "Front";
export type LoanStatus = "Active" | "Closed" | "Voided" | string;

export interface Company {
  code: string;
  name: string;
  tagline?: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  license: string;
  active: boolean;
  created: string;
  features: Record<string, boolean>;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  type: "HO" | "Branch" | string;
  city: string;
  manager: string;
  phone: string;
  email: string;
  address: string;
  active: boolean;
}

export interface Staff {
  id: string;
  name: string;
  designation: string;
  role: string;
  branchId: string;
  ctc: number;
  active: boolean;
  address?: string;
  joined?: string;
  email?: string;
  code?: string;
  sal?: SalaryProfile;
  username?: string;
  mobile?: string;
  /** Mobile OTP login switched on for this user. */
  otpLogin?: boolean;
  /** When a welcome note was last prepared for this user (ISO timestamp). */
  welcomeAt?: string;
  lastLogin?: string;
  /** Sign-in credential: salted PBKDF2 hash (never the password), temporary-password flag and lockout counters. */
  auth?: { salt: string; hash: string; iter: number; mustChange?: boolean; failed?: number; lockedUntil?: number; changedAt?: string };
}

/** One field collection run: everything an agent collected in a single save (regular or overdue entry). */
export interface CollectionBatch {
  id: string;
  no: string;
  kind: "Regular" | "Overdue";
  date: string;
  agentId: string;
  branchId: string;
  groupIds: string[];
  /** Amount that was due on the loans in this batch. */
  expected: number;
  collected: number;
  entries: number;
  payIds: string[];
  by: string;
  at: string;
  status: "Submitted";
}

/** Maker-checker request to void a loan disbursement (used when the policy requires approval). */
export interface VoidRequest {
  id: string;
  loanId: string;
  loanNo: string;
  memberId: string;
  amount: number;
  reason: string;
  by: string;
  at: string;
  status: "Pending" | "Approved" | "Rejected";
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}

export interface SalaryProfile {
  designation: string;
  ctc: number;
  basic: number;
  hra: number;
  conv: number;
  med: number;
  other: number;
  pfPct: number;
  tds: number;
  workDays: number;
  leavePaid: boolean;
  holidayPaid: boolean;
}

export interface Account {
  id: string;
  name: string;
  kind: "Cash" | "Bank" | "Petty" | string;
  branchId: string;
  accNo: string;
  opening: number;
  active: boolean;
  isDefault?: boolean;
}

export interface Member {
  id: string;
  code: string;
  name: string;
  mobile: string;
  aadhaar: string;
  pan: string;
  dob: string;
  gender: string;
  address: string;
  city: string;
  occupation: string;
  branchId: string;
  kyc: "Pending" | "Verified" | string;
  active: boolean;
  groupId: string;
  createdAt: string;
  photo?: string;
  /** When and by whom the Aadhaar / PAN numbers were checked (format and checksum, not a live lookup). */
  idChecks?: { aadhaar?: { at: string; by: string }; pan?: { at: string; by: string } };
  bureau?: Bureau;
}

export interface Bureau {
  bureau: string;
  score: number;
  date: string;
  ref: string;
  by: string;
}

export interface Group {
  id: string;
  code: string;
  name: string;
  type: "JLG" | "SHG" | string;
  branchId: string;
  agentId: string;
  formed: string;
  meetingFreq: string;
  meetingDay: string;
  meetingTime: string;
  venue: string;
  headId: string;
  memberIds: string[];
  status: "Active" | "Inactive" | string;
  cgtDone?: boolean;
  roles?: Record<string, string>;
  meetings?: GroupMeeting[];
}

export interface GroupMeeting {
  id: string;
  date: string;
  status: "Held" | "Cancelled" | string;
  present: number;
  total: number;
  savings: number;
  emi: number;
  notes?: string;
}

export interface ScheduleRow {
  n: number;
  due: string;
  principal: number;
  interest: number;
  total: number;
  paidP: number;
  paidI: number;
  paidOn?: string;
}

export interface Loan {
  id: string;
  no: string;
  memberId: string;
  branchId: string;
  groupId: string;
  purpose: string;
  agentId: string;
  productId: string;
  amount: number;
  rate: number;
  freq: Frequency;
  tenure: number;
  method: InterestMethod;
  model: InterestModel;
  pfPct: number;
  insPct: number;
  gstPct: number;
  loanDate: string;
  disbDate: string;
  firstEmi: string;
  netDisb: number;
  totalInterest: number;
  emi: number;
  pf: number;
  ins: number;
  gst?: number;
  advInt?: number;
  schedule: ScheduleRow[];
  status: LoanStatus;
  mode: string;
  accountId: string;
  type: "Individual" | "Group" | string;
  closedOn?: string;
  remarks?: string;
  [extra: string]: unknown;
}

export interface Payment {
  id: string;
  receipt: string;
  loanId: string;
  memberId: string;
  date: string;
  type: "EMI" | "FullClosure" | "Part Payment" | "Advance" | string;
  principal: number;
  interest: number;
  penalty: number;
  regular?: number;
  arrear?: number;
  advance?: number;
  total: number;
  mode: string;
  accountId: string;
  by: string;
  /** GPS fix captured at collection time (when the policy requires it). */
  geo?: { lat: number; lng: number; acc?: number };
}

export interface Txn {
  id: string;
  date: string;
  accountId: string;
  dir: "in" | "out";
  amount: number;
  type: string;
  ref: string;
  narration: string;
  [extra: string]: unknown;
}

export interface Voucher {
  id: string;
  no: string;
  type: "Receipt" | "Payment" | string;
  date: string;
  accountId: string;
  narration: string;
  lines: { head: string; amount: number; narr: string }[];
  total: number;
  reversed?: boolean;
}

export interface Product {
  id: string;
  name: string;
  amount: number;
  rate: number;
  freq: Frequency;
  tenure: number;
  pf: number;
  ins: number;
  gst: number;
  method: InterestMethod;
  model: InterestModel;
  active?: boolean;
  [extra: string]: unknown;
}

export interface Scheme {
  id: string;
  name: string;
  product?: string;
  note?: string;
  [extra: string]: unknown;
}

export interface Slab {
  min: number;
  max: number | "";
  disb: number;
  coll: number;
  int: number;
}
export interface IncentiveConfig {
  branchId: string;
  effective: string;
  minDisb: number;
  disb: number;
  coll: number;
  int: number;
  penalty: number;
  slabs: Slab[];
}

export interface Policy {
  cgt: boolean;
  loanVoid: boolean;
  sundayRule: "Off" | "Next" | "Prev";
  insurance: "Liability" | "Income";
  gstFees: "Liability" | "Income";
  loanApproval?: boolean;
  /** Days in the past that loan / disbursement / payment dates may be set. 0 = today only. Default 30. */
  backDateDays?: number;
  /** Company-wide: every MFI loan must be approved before cash is disbursed. */
  requireApproval?: boolean;
  /** A void becomes a maker-checker request that another approver must accept. */
  voidNeedsApproval?: boolean;
  /** Collections need a GPS fix, which is stored on the receipt. */
  gpsOnCollect?: boolean;
  /** Restrict attendance marking to a time window (admins bypass it). */
  attWindow?: { on: boolean; inFrom: string; inTo: string; outFrom: string; outTo: string };
  /** The business date follows today's date automatically (default). Off = managed by hand with the end-of-day roll. */
  autoBusinessDate?: boolean;
  /** Users other than Admin see only their own branch's records (default on). */
  branchScope?: boolean;
  /** Gold: interest is recalculated to the payment date entered (default) instead of to today. */
  goldRecalcInterest?: boolean;
  [extra: string]: unknown;
}

export interface Attendance {
  status: string;
  in?: string;
  out?: string;
  remarks?: string;
}

export interface DB {
  businessDate: string;
  seq: Record<string, number>;
  user: { name: string; role: string; email?: string };
  company: Company;
  branches: Branch[];
  staff: Staff[];
  designations: string[];
  roles: [string, string][];
  /** Menu paths each role is NOT allowed to open (Admin always has full access). */
  access?: Record<string, string[]>;
  voidReqs?: VoidRequest[];
  collBatches?: CollectionBatch[];
  accounts: Account[];
  heads: [string, string, string][];
  members: Member[];
  groups: Group[];
  loans: Loan[];
  payments: Payment[];
  txns: Txn[];
  vouchers: Voucher[];
  attendance: Record<string, Attendance>;
  weeklyOff: number[];
  products: Product[];
  schemes: Scheme[];
  incentive: IncentiveConfig;
  policy: Policy;
  goals: { disbursement: number; collection: number; newCustomers: number; npa: number; margin: number };
  budget: { expectedIncome: number; expenses: Record<string, number> };
  /* ---- collections created on demand by feature modules (typed in their own folders) ---- */
  savings?: any[];
  cgtSess?: any[];
  loanReqs?: any[];
  loanBatches?: any[];
  topups?: any[];
  salary?: any[];
  transfers?: any[];
  docs?: any[];
  leaves?: any[];
  leaveTypes?: any[];
  leaveBal?: Record<string, number>;
  letterTpl?: Record<string, any>;
  handovers?: any[];
  coverage?: any[];
  incCalc?: Record<string, any>;
  targets?: Record<string, number>;
  gold?: any;
  /** Books are closed through this date: nothing can be posted on or before it. */
  /** Actions an Admin has chosen per role (overrides the built-in defaults). */
  perms?: Record<string, string[]>;
  closedThrough?: string;
  closeLog?: CloseEntry[];
  /** Bank reconciliation: which cash-book entries the bank has cleared, and the saved reconciliations. */
  bankClear?: Record<string, string>;
  bankRecs?: BankRec[];
  deposits?: Deposit[];
  mandates?: Mandate[];
  chits?: Chit[];
  investors?: Investor[];
  investments?: Investment[];
  presentations?: MandatePresentation[];
  /** Last-used filters and UI preferences per screen. */
  nav?: Record<string, any>;
}

export interface CloseEntry {
  id: string;
  kind: "Close" | "Reopen";
  through: string;
  by: string;
  at: string;
  note: string;
}

export interface BankRec {
  id: string;
  accountId: string;
  statementDate: string;
  statementBalance: number;
  bookBalance: number;
  cleared: number;
  by: string;
  at: string;
}

export interface Deposit {
  id: string;
  no: string;
  kind: "FD" | "RD";
  memberId: string;
  branchId: string;
  /** FD: the lump sum. RD: the monthly instalment. */
  amount: number;
  rate: number;
  months: number;
  startDate: string;
  maturityDate: string;
  maturityValue: number;
  accountId: string;
  status: "Active" | "Closed";
  /** RD: dates the instalments were collected. */
  paid: string[];
  closedOn?: string;
  closeKind?: "Matured" | "Premature";
  payout?: number;
  note?: string;
}

export interface Mandate {
  id: string;
  no: string;
  loanId: string;
  memberId: string;
  bankName: string;
  /** Only the last four digits of the account number are kept. */
  accLast4: string;
  ifsc: string;
  maxAmount: number;
  startDate: string;
  endDate: string;
  status: "Registered" | "Active" | "Suspended" | "Cancelled";
  bounces: number;
  cancelReason?: string;
  createdBy: string;
  createdOn: string;
}

export interface MandatePresentation {
  id: string;
  mandateId: string;
  loanId: string;
  due: string;
  amount: number;
  status: "Pending" | "Success" | "Failed";
  presentedOn: string;
  settledOn?: string;
  reason?: string;
  paymentId?: string;
  receipt?: string;
}

export interface ChitAuction {
  month: number;
  date: string;
  winnerId: string;
  /** Discount the winner accepts off the chit value. */
  bid: number;
  prize: number;
  commission: number;
  /** Share of (bid - commission) credited to each subscriber for this month. */
  dividend: number;
  prizePaid: boolean;
}

export interface ChitCollection {
  id: string;
  month: number;
  memberId: string;
  amount: number;
  date: string;
  receipt: string;
}

export interface Chit {
  id: string;
  no: string;
  name: string;
  value: number;
  /** Number of subscribers = number of months. */
  size: number;
  commissionPct: number;
  startDate: string;
  status: "Active" | "Closed";
  subscribers: string[];
  auctions: ChitAuction[];
  collections: ChitCollection[];
  createdBy: string;
}

export interface Investor {
  id: string;
  code: string;
  name: string;
  mobile: string;
  pan: string;
  email: string;
  active: boolean;
  createdOn: string;
}

export interface Investment {
  id: string;
  no: string;
  investorId: string;
  amount: number;
  /** Interest rate per year (simple interest). */
  rate: number;
  startDate: string;
  months: number;
  maturityDate: string;
  payout: "Monthly" | "At maturity";
  accountId: string;
  status: "Active" | "Repaid";
  /** Interest paid out so far, with dates. */
  interestPaid: { date: string; amount: number }[];
  repaidOn?: string;
}
