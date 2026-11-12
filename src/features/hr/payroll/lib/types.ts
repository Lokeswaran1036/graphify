export type SalaryStatus = "Draft" | "Approved" | "Paid";

export interface SalaryRecord {
  id: string;
  staffId: string;
  month: string;
  base: number;
  allow: number;
  gross: number;
  pf: number;
  tds: number;
  net: number;
  days: number;
  noAtt: boolean;
  status: SalaryStatus;
  paidOn?: string;
  voucher?: string;
}

export interface IncentiveResult {
  loans: number;
  disb: number;
  pc: number;
  ic: number;
  od: number;
  a: number;
  b: number;
  c: number;
  pen: number;
  total: number;
  q: boolean;
  at?: string;
}

export interface Handover {
  id: string;
  date: string;
  from: string;
  to: string;
  mode: "Bulk" | "Selective";
  notes: string;
  sum: string;
}

export interface CoverageRow {
  id: string;
  date: string;
  absent: string;
  cover: string;
  reason: string;
}
