/* MFI loan schemes: form model, validation and persistence (`db.schemes`, same fields as the legacy app). */
import type { DB, Frequency, InterestMethod } from "@/lib/types";
import { schemeConfig, type SchemeConfig } from "@/lib/domain/loan-requests";
import { FieldError } from "@/lib/domain/form-errors";
import { num, uid } from "@/lib/utils";

export const ELIGIBLE_GROUPS = ["Both (JLG & SHG)", "JLG Only", "SHG Only", "Individual"] as const;
export const SCHEME_FEE_TYPES = ["% of Loan", "₹ Fixed"] as const;
export const tenureUnit = (f: Frequency) => (f === "Weekly" ? "wk" : f === "Fortnightly" ? "fn" : "mo");

export interface SchemeForm {
  name: string; desc: string; cat: string; groups: string;
  rate: string; calc: InterestMethod; freq: Frequency; mor: string;
  minTen: string; maxTen: string; minAmt: string; maxAmt: string;
  pf: string; pfT: string; ins: string; insT: string; doc: string; docT: string; gst: string; pen: string; penU: string; grace: string; maxConc: string;
  pre: string; lock: string;
  adv: boolean; r78: boolean; mgr: boolean; pmmy: boolean; active: boolean;
}

const s = (v: unknown) => (v == null ? "" : String(v));

export function schemeToForm(c: SchemeConfig): SchemeForm {
  return {
    name: c.name ?? "", desc: c.desc, cat: c.cat, groups: c.groups, rate: s(c.rate), calc: c.calc, freq: c.freq, mor: s(c.mor),
    minTen: s(c.minTen), maxTen: s(c.maxTen), minAmt: s(c.minAmt), maxAmt: s(c.maxAmt),
    pf: s(c.pf), pfT: c.pfT, ins: s(c.ins), insT: c.insT, doc: s(c.doc), docT: c.docT, gst: s(c.gst), pen: s(c.pen), penU: c.penU, grace: s(c.grace), maxConc: s(c.maxConc),
    pre: s(c.pre), lock: s(c.lock), adv: c.adv, r78: c.r78, mgr: c.mgr, pmmy: c.pmmy, active: c.active,
  };
}

export const emptySchemeForm = (db: DB): SchemeForm => schemeToForm(schemeConfig(db, { id: "", name: "" }));

function validate(db: DB, f: SchemeForm, id?: string) {
  const name = f.name.trim();
  if (!name) throw new FieldError("name", "Scheme name is required");
  if (name.length > 60) throw new FieldError("name", "Scheme name is too long (maximum 60 characters)");
  if (db.schemes.some((x) => x.id !== id && String(x.name).trim().toLowerCase() === name.toLowerCase())) throw new FieldError("name", "A scheme with this name already exists");
  if (f.rate === "" || num(f.rate) < 0) throw new FieldError("rate", "Enter the interest rate");
  if (num(f.rate) > 120) throw new FieldError("rate", "Interest rate cannot exceed 120% per year");
  if (num(f.maxTen) > 600) throw new FieldError("maxTen", "Max tenure cannot exceed 600");
  const feeMsg = "Fees, GST and pre-closure charge must be between 0 and 100% (flat amounts up to 1,00,00,000)";
  for (const k of ["gst", "pre"] as const) if (num(f[k]) < 0 || num(f[k]) > 100) throw new FieldError(k, feeMsg);
  for (const [k, t] of [["pf", "pfT"], ["ins", "insT"], ["doc", "docT"]] as const)
    if (num(f[k]) < 0 || num(f[k]) > (/Fixed/.test(f[t]) ? 1e7 : 100)) throw new FieldError(k, feeMsg);
  for (const k of ["grace", "lock", "mor", "maxConc", "pen"] as const)
    if (num(f[k]) < 0 || num(f[k]) > 1e4) throw new FieldError(k, "Grace days, lock-in, moratorium, concurrent loans and penalty must be sensible non-negative numbers");
  const mn = num(f.minTen);
  const mx = num(f.maxTen);
  if (mn < 1) throw new FieldError("minTen", "Tenure limits must be at least 1");
  if (mx < 1) throw new FieldError("maxTen", "Tenure limits must be at least 1");
  if (mn > mx) throw new FieldError("minTen", "Min tenure cannot exceed max tenure");
  if (num(f.minAmt) <= 0) throw new FieldError("minAmt", "Min loan amount is required");
  if (f.maxAmt !== "" && num(f.maxAmt) < num(f.minAmt)) throw new FieldError("maxAmt", "Max loan amount cannot be below the minimum");
}

/** Validates and creates or updates a scheme. */
export function saveScheme(d: DB, id: string | undefined, f: SchemeForm): string {
  validate(d, f, id);
  const fields = {
    name: f.name.trim(), desc: f.desc, cat: f.cat || "General", groups: f.groups, rate: num(f.rate), calc: f.calc, freq: f.freq, mor: num(f.mor),
    minTen: num(f.minTen), maxTen: num(f.maxTen), minAmt: num(f.minAmt), maxAmt: f.maxAmt === "" ? "" : num(f.maxAmt),
    pf: num(f.pf), pfT: f.pfT, ins: num(f.ins), insT: f.insT, doc: num(f.doc), docT: f.docT, gst: num(f.gst), pen: num(f.pen), penU: f.penU,
    grace: num(f.grace), maxConc: num(f.maxConc), pre: num(f.pre), lock: num(f.lock), adv: f.adv, r78: f.r78, mgr: f.mgr, pmmy: f.pmmy, active: f.active,
  };
  const existing = id ? d.schemes.find((x) => x.id === id) : undefined;
  if (id && !existing) throw new Error("Scheme not found");
  if (existing) {
    Object.assign(existing, fields);
    return existing.id;
  }
  const n = { id: uid(), ...fields };
  d.schemes.push(n);
  return n.id;
}

/** Switches a scheme on or off. A scheme that still derives its limits from a product gets them written out first. */
export function toggleScheme(d: DB, id: string): boolean {
  const sc = d.schemes.find((x) => x.id === id);
  if (!sc) throw new Error("Scheme not found");
  Object.assign(sc, schemeConfig(d, sc));
  sc.active = !sc.active;
  return sc.active as boolean;
}
