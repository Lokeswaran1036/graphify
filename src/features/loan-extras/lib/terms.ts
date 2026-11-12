import type { DB, Frequency, InterestMethod, InterestModel } from "@/lib/types";
import { calcFull, type PricingInput } from "@/lib/domain/loan-requests";
import { addDays, isIso, num } from "@/lib/utils";

export type LoanTermsInput = PricingInput & { loanDate?: string; disbDate: string };

/** Loan fields derived from a set of terms (schedule, EMI, fees, net disbursement). The caller validates the terms first. */
export function termsToLoan(db: DB, t: LoanTermsInput) {
  const c = calcFull(db, t);
  return {
    amount: num(t.amount), rate: num(t.rate), freq: t.freq as Frequency, tenure: Math.round(num(t.tenure)), method: t.method as InterestMethod, model: t.model as InterestModel,
    pfPct: num(t.pf), insPct: num(t.ins), gstPct: num(t.gst), docPct: num(t.doc), loanDate: t.loanDate || t.disbDate, disbDate: t.disbDate,
    firstEmi: t.firstEmi || c.schedule[0].due, netDisb: c.net, grossNet: c.net, totalInterest: c.totalInt, emi: c.emi, pf: c.pf, ins: c.ins, gst: c.gst,
    doc: c.doc, advInt: c.advInt, schedule: c.schedule,
  };
}

/** True when any date is malformed, before 2000 or more than two years ahead of the business date. */
export const datesInvalid = (db: DB, dates: string[]) => dates.some((x) => !isIso(x) || x < "2000-01-01" || x > addDays(db.businessDate, 730));
