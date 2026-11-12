import { create } from "zustand";
import type { DB } from "@/lib/types";
import { applyPay, activeBatchOf, dues, gold, goldSeq, lastTxDate, loanById, outP, defaultAccount } from "../lib/engine";
import type { GoldForeclosure } from "../lib/types";
import { dshow, inr, money, num, uid } from "@/lib/utils";

export interface FclRow { loanId: string; P: number; I: number; pen: number; fcl: number }
/** The selection carried from the selection screen to the confirmation screen. */
export interface FclDraft { mid: string; date: string; mode: string; accountId: string; ref: string; remarks: string; rows: FclRow[] }

export const useFclDraft = create<{ draft: FclDraft | null; set: (d: FclDraft | null) => void }>((set) => ({ draft: null, set: (draft) => set({ draft }) }));

export interface FclLoanState { on: boolean; I: string; pen: string; fcl: string }
export type FclInput = Record<string, FclLoanState>;

/** Starting values for every loan of a member as of `date`: all dues, nothing selected. */
export function initialFclState(db: DB, mid: string, date: string, keep?: FclDraft | null): FclInput {
  const out: FclInput = {};
  for (const l of gold(db).loans.filter((x) => x.status === "Active" && x.memberId === mid)) {
    const d = dues(db, l, date);
    const old = keep?.rows.find((r) => r.loanId === l.id);
    out[l.id] = { on: !!old, I: String(old ? old.I : d.I), pen: String(old ? old.pen : d.pen), fcl: String(old ? old.fcl : d.fcl) };
  }
  return out;
}

/** Validates the selection screen and builds the draft. Throws a readable Error (waiver values may only go down). */
export function buildFclDraft(db: DB, mid: string, f: { date: string; mode: string; accountId: string; ref: string; remarks: string }, st: FclInput): FclDraft {
  const sel = gold(db).loans.filter((l) => l.status === "Active" && l.memberId === mid && st[l.id]?.on);
  if (!sel.length) throw new Error("Select at least one loan to foreclose");
  if (!f.date || f.date > db.businessDate) throw new Error("Closure date cannot be in the future");
  for (const l of sel) {
    const s = st[l.id];
    const dd = dues(db, l, f.date);
    if (f.date < lastTxDate(db, l)) throw new Error(`${l.no}: closure date cannot be earlier than the last transaction (${dshow(lastTxDate(db, l))})`);
    for (const [v, label, max] of [[s.I, "Interest", dd.I], [s.pen, "Penalty", dd.pen], [s.fcl, "FCL charge", dd.fcl]] as const) {
      if (num(v) < 0) throw new Error(`${l.no}: ${label} cannot be negative`);
      if (num(v) > max) throw new Error(`${l.no}: ${label} cannot exceed ${inr(max)} (nearest valid value is ${max})`);
    }
  }
  const accountId = f.accountId || defaultAccount(db, f.mode, sel[0].branchId);
  if (!accountId) throw new Error("No suitable cash / bank account found — create one first");
  return {
    mid, date: f.date, mode: f.mode, accountId, ref: f.ref, remarks: f.remarks,
    rows: sel.map((l) => ({ loanId: l.id, P: dues(db, l, f.date).P, I: money(num(st[l.id].I)), pen: money(num(st[l.id].pen)), fcl: money(num(st[l.id].fcl)) })),
  };
}

/** Loans of the draft whose gold is currently repledged with a bank. */
export const repledgedIn = (db: DB, dr: FclDraft) => dr.rows.flatMap((r) => { const l = loanById(db, r.loanId); return l && activeBatchOf(db, l) ? [l] : []; });

/** Closes every loan of the draft with one BFC receipt. Posts each receipt through `applyPay`. */
export function foreclose(d: DB, dr: FclDraft): GoldForeclosure {
  for (const r of dr.rows) {
    const l = loanById(d, r.loanId);
    if (!l) throw new Error("Loan not found");
    if (l.status !== "Active") throw new Error(`${l.no} is no longer active`);
    if (outP(l) !== r.P) throw new Error(`${l.no}: balance changed — please re-select`);
  }
  const fc: GoldForeclosure = { id: uid(), no: goldSeq(d, "fcl", 5, `BFC-${d.businessDate.slice(0, 4)}-`), date: dr.date, memberId: dr.mid, rows: [], mode: dr.mode, accountId: dr.accountId, ref: dr.ref, remarks: dr.remarks, total: 0, by: d.user.name };
  for (const r of dr.rows) {
    const l = loanById(d, r.loanId);
    if (!l) continue;
    const pay = applyPay(d, l, { date: dr.date, type: "Foreclosure", mode: dr.mode, accountId: dr.accountId, ref: dr.ref, principal: r.P, interest: r.I, penalty: r.pen, fcl: r.fcl, remarks: dr.remarks, close: true, fclId: fc.id });
    fc.rows.push({ loanId: l.id, principal: r.P, interest: r.I, penalty: r.pen, fcl: r.fcl, total: pay.total, payId: pay.id });
    fc.total += pay.total;
  }
  gold(d).fcls.push(fc);
  return fc;
}
