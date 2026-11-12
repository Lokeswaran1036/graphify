/* Gold loan module data model. Field names match the legacy `S.gold` so saved data stays compatible. */

export type GoldStatus = "Active" | "Closed" | "Auctioned" | "Initiated" | "Cancelled";
export type GoldPayType = "InterestOnly" | "PartPayment" | "FullRedemption" | "EMI" | "Foreclosure" | "Auction";

export interface GoldRate {
  date: string;
  c24: number;
  c22: number;
  c20: number;
  c18: number;
}

export interface ItemType {
  id: string;
  name: string;
  sort: number;
}

export interface Slab {
  name: string;
  from: number;
  to: number;
  rate: number;
  on: boolean;
}

export interface GoldScheme {
  id: string;
  name: string;
  desc: string;
  rate: number;
  type: string;
  calc: string;
  dayCount: string;
  rounding: string;
  minInt: number | "";
  slabOn: boolean;
  slabMode: string;
  slabs: Slab[];
  preClosePct: number;
  lockIn: number;
  ltv: number;
  minAmt: number;
  maxAmt: number;
  minDays: number;
  maxDays: number;
  penalty: number;
  grace: number;
  pf: number;
  pfType: string;
  allowEmi: boolean;
  active: boolean;
}

/** A ready-made gold loan: scheme terms are fixed, the tenure is fixed and the ticket is capped per gram. */
export interface GoldProduct {
  id: string;
  name: string;
  schemeId: string;
  /** Maximum loan per gram of net gold weight (rupees). 0 = no per-gram cap. */
  amountPerGram: number;
  /** Maximum ticket size (rupees). 0 = no cap. */
  maxAmount: number;
  tenureDays: number;
  active: boolean;
}

export interface GoldBank {
  id: string;
  name: string;
  branch: string;
  accNo: string;
  holder: string;
  ifsc: string;
  rate: number;
  pf: number;
  appr: number;
  contact: string;
  phone: string;
  active: boolean;
}

export interface GoldItem {
  type: string;
  purity: string;
  gross: number;
  stone: number;
  net: number;
  pieces: number;
  hallmark: string;
  desc: string;
  photo: string;
  rate: number;
}

/** Principal movement: positive = disbursed / top-up, negative = repaid. */
export interface LoanEvent {
  d: string;
  a: number;
  pid?: string;
  tu?: boolean;
  wo?: boolean;
}

export interface EmiRow {
  n: number;
  due: string;
  p: number;
  i: number;
  paidP: number;
  paidI: number;
}

export interface EmiPlan {
  n: number;
  amt: number;
  tot: number;
  sched: EmiRow[];
}

export interface Topup {
  date: string;
  amount: number;
  due: string;
  remarks: string;
  accountId: string;
}

export interface GoldLoan {
  /** Set when the loan was written under a predefined product. */
  productId?: string;
  id: string;
  no: string;
  memberId: string;
  branchId: string;
  date: string;
  due: string;
  amount: number;
  rate: number;
  schemeId: string;
  ltv: number;
  goldValue: number;
  pledgeRate: number;
  penaltyRate: number;
  pf: number;
  staffId: string;
  items: GoldItem[];
  emi: EmiPlan | null;
  mode: string;
  accountId: string;
  ref: string;
  witness: string;
  remarks: string;
  status: GoldStatus;
  ev: LoanEvent[];
  topups: Topup[];
  packet: string;
  batchId: string;
  createdBy: string;
  seeded: boolean;
  closedOn?: string;
  closedBy?: string;
  renewals?: { date: string; oldDue: string; newDue: string; paid: number }[];
  releases?: { date: string; items: GoldItem[] }[];
}

export interface EmiAlloc {
  n: number;
  p: number;
  i: number;
}

export interface GoldPayment {
  id: string;
  no: string;
  date: string;
  loanId: string;
  memberId: string;
  type: GoldPayType;
  mode: string;
  accountId: string;
  ref: string;
  principal: number;
  interest: number;
  penalty: number;
  fcl: number;
  total: number;
  remarks?: string;
  by: string;
  fclId?: string;
  alloc?: EmiAlloc[];
  reversed?: boolean;
  reversedOn?: string;
  seeded?: boolean;
}

export interface GoldBatch {
  id: string;
  no: string;
  loanIds: string[];
  bankId: string;
  bankName: string;
  bankBranch: string;
  accNo: string;
  holder: string;
  date: string;
  due: string;
  rate: number;
  amount: number;
  pfVal: number;
  pfType: string;
  pfAmt: number;
  appr: number;
  packet: string;
  remarks: string;
  status: GoldStatus;
  disbursed: number;
  activatedOn: string;
  closedOn: string;
  accountId?: string;
  cancelReason?: string;
  closure?: { amount: number; principal: number; interest: number; accountId: string };
}

export interface GoldForeclosure {
  id: string;
  no: string;
  date: string;
  memberId: string;
  rows: { loanId: string; principal: number; interest: number; penalty: number; fcl: number; total: number; payId: string }[];
  mode: string;
  accountId: string;
  ref: string;
  remarks: string;
  total: number;
  by: string;
}

export interface GoldAuction {
  id: string;
  no: string;
  loanId: string;
  date: string;
  buyer: string;
  sale: number;
  dues: number;
  principal: number;
  interest: number;
  penalty: number;
  recovered: number;
  surplus: number;
  refund: number;
  shortfall: number;
  lossP: number;
  accountId: string;
  weight: number;
  cost: number;
}

export interface GoldNotice {
  id: string;
  no: string;
  loanId: string;
  date: string;
  type: string;
  amount: number;
  odDays: number;
}

export interface GoldSettings {
  maxLtv: number;
  defaultLtv: number;
  auctionDays: number;
}

export interface GoldDB {
  seeded?: boolean;
  seq: Record<string, number>;
  rates: GoldRate[];
  itemTypes: ItemType[];
  schemes: GoldScheme[];
  products?: GoldProduct[];
  banks: GoldBank[];
  loans: GoldLoan[];
  payments: GoldPayment[];
  batches: GoldBatch[];
  fcls: GoldForeclosure[];
  auctions: GoldAuction[];
  notices: GoldNotice[];
  settings: GoldSettings;
}

export interface Dues {
  P: number;
  I: number;
  pen: number;
  fcl: number;
  total: number;
  age: number;
  odDays: number;
  od: number;
  overdue: boolean;
  odNow: boolean;
}
