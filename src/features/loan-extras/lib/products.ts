/* Loan products: form model, validation and persistence (`db.products`, same fields as the legacy app). */
import type { DB, Frequency, InterestMethod } from "@/lib/types";
import { calcFull, feePct, type CustomRow, type FullQuote, type PricingInput, type ProductConfig } from "@/lib/domain/loan-requests";
import { calcLoan } from "@/lib/engine";
import { FieldError } from "@/lib/domain/form-errors";
import { inr2, num, uid } from "@/lib/utils";

export const FEE_TYPES = ["Flat(₹)", "Percentage(%)"] as const;
export const isFlat = (t: string) => /Flat/.test(t);

export interface ScheduleRowDraft { offset: string; principal: string; interest: string }

/** Everything the product form collects; numbers are text while the user types. */
export interface ProductForm {
  name: string; desc: string; amount: string; rate: string; tenure: string; freq: Frequency; method: InterestMethod; cut: boolean;
  pfT: string; pfV: string; piT: string; piV: string; pdT: string; pdV: string; gst: string;
  pen: string; penU: string; grace: string; pre: string; lock: string;
  rows: ScheduleRowDraft[];
}

export type StoredProduct = ProductConfig & {
  pfType?: string; pfVal?: number; insType?: string; insVal?: number; docType?: string; docVal?: number; penalty?: number; penUnit?: string; grace?: number;
};

const s = (v: unknown) => (v == null ? "" : String(v));

export function emptyProductForm(): ProductForm {
  return {
    name: "", desc: "", amount: "", rate: "", tenure: "", freq: "Weekly", method: "Flat", cut: false,
    pfT: FEE_TYPES[0], pfV: "0", piT: FEE_TYPES[0], piV: "0", pdT: FEE_TYPES[0], pdV: "0", gst: "0", pen: "0", penU: "%", grace: "0", pre: "0", lock: "0", rows: [],
  };
}

/** A product saved before fee types existed keeps its percentages as percentages. */
export function productToForm(p: ProductConfig): ProductForm {
  const x = p as StoredProduct;
  return {
    name: x.name, desc: x.desc ?? "", amount: s(x.amount), rate: s(x.rate), tenure: s(x.tenure), freq: x.freq, method: x.method, cut: x.model === "Cut",
    pfT: x.pfType ?? FEE_TYPES[1], pfV: s(x.pfVal ?? x.pf ?? 0), piT: x.insType ?? FEE_TYPES[1], piV: s(x.insVal ?? x.ins ?? 0),
    pdT: x.docType ?? FEE_TYPES[1], pdV: s(x.docVal ?? x.docPct ?? 0), gst: s(x.gst ?? 0),
    pen: s(x.penalty ?? 0), penU: x.penUnit ?? "%", grace: s(x.grace ?? 0), pre: s(x.preFine ?? 0), lock: s(x.lockIn ?? 0),
    rows: (x.sched ?? []).map((r) => ({ offset: s(r.offset), principal: s(r.principal), interest: s(r.interest) })),
  };
}

const customRows = (rows: ScheduleRowDraft[]): CustomRow[] => rows.map((r) => ({ offset: num(r.offset), principal: num(r.principal), interest: num(r.interest) }));

export function formPricing(f: ProductForm, withSchedule = true): PricingInput {
  const a = num(f.amount);
  return {
    amount: a, rate: f.rate, freq: f.freq, tenure: f.tenure, method: f.method, model: f.cut ? "Cut" : "Standard",
    pf: feePct(f.pfT, f.pfV, a), ins: feePct(f.piT, f.piV, a), gst: f.gst, doc: feePct(f.pdT, f.pdV, a), sched: withSchedule && f.rows.length ? customRows(f.rows) : null,
  };
}

export const productQuote = (db: DB, f: ProductForm): FullQuote => calcFull(db, formPricing(f));

export const scheduleSums = (rows: ScheduleRowDraft[]) => ({ principal: rows.reduce((a, r) => a + num(r.principal), 0), interest: rows.reduce((a, r) => a + num(r.interest), 0) });

/** Rows computed from the product parameters (the "Auto-generate" button). */
export function generateRows(db: DB, f: ProductForm): ScheduleRowDraft[] {
  const p = formPricing(f, false);
  if (!num(p.amount) || !num(p.tenure)) throw new FieldError("tenure", "Enter loan amount and tenure first");
  return calcLoan(db, p).schedule.map((r, i) => ({ offset: String(i), principal: String(r.principal), interest: String(r.interest) }));
}

function validate(db: DB, f: ProductForm, id?: string) {
  const a = num(f.amount);
  const name = f.name.trim();
  if (!name) throw new FieldError("name", "Product name is required");
  if (name.length > 60) throw new FieldError("name", "Product name is too long (maximum 60 characters)");
  if (db.products.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) throw new FieldError("name", "A product with this name already exists");
  if (a <= 0) throw new FieldError("amount", "Loan amount must be greater than zero");
  if (a > 1e9) throw new FieldError("amount", "Loan amount is too large (maximum 1,00,00,00,000)");
  if (f.rate === "" || num(f.rate) < 0) throw new FieldError("rate", "Enter the interest rate");
  if (num(f.rate) > 120) throw new FieldError("rate", "Interest rate cannot exceed 120% per year");
  if (!(num(f.tenure) >= 1)) throw new FieldError("tenure", "Tenure must be at least 1 instalment");
  if (num(f.tenure) > 600) throw new FieldError("tenure", "Tenure cannot exceed 600 instalments");
  for (const k of ["gst", "pre"] as const) if (num(f[k]) < 0 || num(f[k]) > 100) throw new FieldError(k, "GST and pre-closure fine must be between 0 and 100");
  for (const k of ["grace", "lock", "pen"] as const) if (num(f[k]) < 0 || num(f[k]) > 1e6) throw new FieldError(k, "Penalty, grace and lock-in cannot be negative");
  for (const [v, t] of [["pfV", "pfT"], ["piV", "piT"], ["pdV", "pdT"]] as const)
    if (num(f[v]) < 0 || num(f[v]) > (isFlat(f[t]) ? 1e7 : 100)) throw new FieldError(v, "Fees must be between 0 and 100% (or a sensible flat amount)");
  if (f.rows.length) {
    const sum = scheduleSums(f.rows);
    if (Math.round(sum.principal) !== Math.round(a)) throw new FieldError("sched", `Schedule principal ${inr2(sum.principal)} must equal the loan amount ${inr2(a)}`);
    if (f.rows.length !== Math.round(num(f.tenure))) throw new FieldError("tenure", `Tenure (${f.tenure}) must equal the number of schedule rows (${f.rows.length})`);
  }
  if (productQuote(db, f).net <= 0) throw new FieldError("pfV", "Net disbursement would not be positive – check the fees");
}

/** Validates and creates or updates a product; returns its id. */
export function saveProduct(d: DB, id: string | undefined, f: ProductForm): string {
  validate(d, f, id);
  const p = formPricing(f);
  const fields = {
    name: f.name.trim(), desc: f.desc, amount: num(f.amount), rate: num(f.rate), freq: f.freq, tenure: Math.round(num(f.tenure)), method: f.method,
    model: p.model!, pf: num(p.pf), ins: num(p.ins), gst: num(f.gst), docPct: num(p.doc),
    pfType: f.pfT, pfVal: num(f.pfV), insType: f.piT, insVal: num(f.piV), docType: f.pdT, docVal: num(f.pdV),
    penalty: num(f.pen), penUnit: f.penU, grace: num(f.grace), preFine: num(f.pre), lockIn: num(f.lock), sched: f.rows.length ? customRows(f.rows) : null,
  };
  const existing = id ? d.products.find((x) => x.id === id) : undefined;
  if (id && !existing) throw new Error("Product not found");
  if (existing) {
    Object.assign(existing, fields);
    return existing.id;
  }
  const n = { id: uid(), active: true, ...fields };
  d.products.push(n);
  return n.id;
}

export function toggleProduct(d: DB, id: string): boolean {
  const p = d.products.find((x) => x.id === id);
  if (!p) throw new Error("Product not found");
  p.active = p.active === false;
  return p.active;
}
