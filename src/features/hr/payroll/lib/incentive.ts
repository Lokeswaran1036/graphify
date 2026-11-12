import type { DB, Slab, Staff } from "@/lib/types";
import { activeLoans, loanStats } from "@/lib/engine";
import { FieldError } from "@/lib/domain/form-errors";
import { isIso, num } from "@/lib/utils";
import type { IncentiveResult } from "./types";

type SlabKey = "disb" | "coll" | "int";

/** Cumulative slab incentive: each slab's % applies to the part of the monthly total that falls inside it. */
export function slabCalc(total: number, slabs: Slab[], key: SlabKey): number {
  let a = 0;
  for (const s of slabs) {
    const hi = s.max === "" ? Infinity : s.max;
    if (total > s.min) a += ((Math.min(total, hi) - s.min) * s[key]) / 100;
  }
  return a;
}

export const incKey = (staffId: string, ms: string) => `${staffId}|${ms}`;

/** Live incentive figures of a staff member for a month (YYYY-MM). */
export function incCalc(db: DB, s: Staff, ms: string): IncentiveResult {
  const I = db.incentive;
  const L = db.loans.filter((l) => l.agentId === s.id && l.status !== "Voided");
  const inM = (d: string) => d.startsWith(ms);
  const disbL = L.filter((l) => inM(l.disbDate));
  const disb = disbL.reduce((a, l) => a + l.amount, 0);
  const P = db.payments.filter((p) => inM(p.date) && L.some((l) => l.id === p.loanId));
  const pc = P.reduce((a, p) => a + p.principal, 0);
  const ic = P.reduce((a, p) => a + p.interest, 0);
  const od = activeLoans(db).filter((l) => l.agentId === s.id && loanStats(db, l).overdue > 0).length;
  const q = disb >= I.minDisb && (!I.branchId || s.branchId === I.branchId);
  let a = 0, b = 0, c = 0;
  if (q) {
    if (I.slabs.length) {
      a = slabCalc(disb, I.slabs, "disb");
      b = slabCalc(pc, I.slabs, "coll");
      c = slabCalc(ic, I.slabs, "int");
    } else {
      a = (disb * I.disb) / 100;
      b = (pc * I.coll) / 100;
      c = (ic * I.int) / 100;
    }
  }
  const pen = q ? od * I.penalty : 0;
  return { loans: disbL.length, disb, pc, ic, od, a: Math.round(a), b: Math.round(b), c: Math.round(c), pen, total: Math.max(0, Math.round(a + b + c) - pen), q };
}

export function calculateIncentive(db: DB, staffId: string, ms: string): IncentiveResult {
  const s = db.staff.find((x) => x.id === staffId);
  if (!s) throw new Error("Staff member not found");
  const r = { ...incCalc(db, s, ms), at: db.businessDate };
  (db.incCalc ??= {})[incKey(staffId, ms)] = r;
  return r;
}

/* ------------------------------------------------------------------ rules */
export interface SlabInput {
  min: string;
  max: string;
  disb: string;
  coll: string;
  int: string;
}
export interface IncentiveInput {
  branchId: string;
  effective: string;
  minDisb: string;
  disb: string;
  coll: string;
  int: string;
  penalty: string;
  slabs: SlabInput[];
}

export const incentiveInput = (c: DB["incentive"]): IncentiveInput => ({
  branchId: c.branchId, effective: c.effective, minDisb: String(c.minDisb), disb: String(c.disb), coll: String(c.coll), int: String(c.int), penalty: String(c.penalty),
  slabs: c.slabs.map((s) => ({ min: String(s.min), max: String(s.max), disb: String(s.disb), coll: String(s.coll), int: String(s.int) })),
});

export function saveIncentiveConfig(db: DB, i: IncentiveInput) {
  if (!isIso(i.effective)) throw new FieldError("effective", "Enter the effective date");
  const rates = { minDisb: num(i.minDisb), disb: num(i.disb), coll: num(i.coll), int: num(i.int), penalty: num(i.penalty) };
  (Object.keys(rates) as (keyof typeof rates)[]).forEach((k) => {
    if (rates[k] < 0) throw new FieldError(k, "Values cannot be negative");
  });
  const slabs: Slab[] = i.slabs.map((s) => ({ min: num(s.min), max: s.max.trim() === "" ? "" : num(s.max), disb: num(s.disb), coll: num(s.coll), int: num(s.int) }));
  slabs.forEach((s, n) => {
    if (s.min < 0 || s.disb < 0 || s.coll < 0 || s.int < 0) throw new Error(`Slab ${n + 1}: values cannot be negative`);
    if (s.max !== "" && s.max <= s.min) throw new Error(`Slab ${n + 1}: Max must be greater than Min`);
    const prev = slabs[n - 1];
    if (prev && prev.max !== "" && s.min < prev.max) throw new Error(`Slab ${n + 1} overlaps the previous slab`);
    if (n < slabs.length - 1 && s.max === "") throw new Error("Only the last slab may have a blank Max");
  });
  Object.assign(db.incentive, { branchId: i.branchId, effective: i.effective, ...rates, slabs });
}
