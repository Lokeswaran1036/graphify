/* Finance rules: cash book maths, voucher / transfer posting, account maintenance and the forecast.
   Mutators take a draft DB (use inside `useDB.getState().update`) and throw Error with a user-readable message. */
import { requirePerm } from "@/lib/permissions";
import type { Account, DB, Txn, Voucher } from "@/lib/types";
import { acctBal, accountOf, activeLoans, addTxn, instDone, instOwed, loanStats, nextSeq } from "@/lib/engine";
import { FieldError } from "@/lib/domain/form-errors";
import { addDays, fd, inr2, isIso, num, uid } from "@/lib/utils";

const r2 = (n: number) => Math.round(n * 100) / 100;
const MAX = 1e11;

export const isTransfer = (t: Txn) => t.type === "Transfer" || t.type === "Adjustment";
export const headOf = (db: DB, code: string) => db.heads.find((h) => h[0] === code);
export const activeAccounts = (db: DB) => db.accounts.filter((a) => a.active);
export const accountLabel = (a: Account) => `${a.name} (${a.kind})`;

/* ------------------------------------------------------------------ cash book */
export type CashLine = [label: string, amount: number];

export function cashBook(db: DB, from: string, to: string, branchId: string) {
  const accts = db.accounts.filter((a) => !branchId || a.branchId === branchId);
  const ids = new Set(accts.map((a) => a.id));
  const tx = db.txns.filter((t) => ids.has(t.accountId) && t.date >= from && t.date <= to);
  const dayBefore = addDays(from, -1);
  const opening = accts.reduce((s, a) => s + acctBal(db, a.id, dayBefore), 0);
  const ins = tx.filter((t) => t.dir === "in" && !isTransfer(t));
  const outs = tx.filter((t) => t.dir === "out" && !isTransfer(t));
  const group = (arr: Txn[]): CashLine[] => {
    const m = new Map<string, number>();
    arr.forEach((t) => m.set(t.type, (m.get(t.type) ?? 0) + t.amount));
    return [...m.entries()];
  };
  const tin = ins.reduce((a, t) => a + t.amount, 0);
  const tout = outs.reduce((a, t) => a + t.amount, 0);
  const adj = tx.filter(isTransfer).reduce((a, t) => a + (t.dir === "in" ? t.amount : -t.amount), 0);
  const closing = opening + tin - tout + adj;
  const receivedGroups = group(ins);
  const paidGroups = group(outs);
  const left: CashLine[] = [["Opening Balance", opening], ...receivedGroups.map(([k, v]): CashLine => [k === "MFI EMI" ? "MFI Loan Collections (EMI)" : k, v])];
  const right: CashLine[] = paidGroups.map(([k, v]): CashLine => [k === "MFI Disbursement" ? "MFI Loan Disbursements" : k, v]);
  if (adj > 0) left.push(["Adjustments (net)", adj]);
  else if (adj < 0) right.push(["Adjustments (net)", -adj]);
  right.push(["Closing Balance", closing]);
  const totalDr = left.reduce((a, r) => a + r[1], 0);
  const totalCr = right.reduce((a, r) => a + r[1], 0);

  const sumTx = (id: string, dir: "in" | "out") => db.txns.filter((t) => t.accountId === id && t.dir === dir && t.date >= from && t.date <= to).reduce((a, t) => a + t.amount, 0);
  const position = accts
    .filter((a) => a.active)
    .map((a) => {
      const o = acctBal(db, a.id, dayBefore);
      const i = sumTx(a.id, "in");
      const u = sumTx(a.id, "out");
      return { account: a, opening: o, in: i, out: u, closing: o + i - u };
    });
  return { txCount: tx.length, opening, tin, tout, closing, left, right, totalDr, totalCr, receivedGroups, paidGroups, position };
}

/* ------------------------------------------------------------------ vouchers */
export interface VoucherInput {
  date: string;
  accountId: string;
  narration: string;
  lines: { head: string; amount: string; narr: string }[];
}

const validDate = (d: string, today: string) => isIso(d) && d <= today && d >= "2000-01-01";

export function postVoucher(db: DB, kind: "receipt" | "payment", input: VoucherInput): Voucher {
  requirePerm(db, "finance.post");
  const rcpt = kind === "receipt";
  if (!validDate(input.date, db.businessDate)) throw new FieldError("date", "Enter a valid voucher date (not in the future)");
  const acc = accountOf(db, input.accountId);
  if (!acc || !acc.active) throw new FieldError("accountId", "Select a cash / bank account");
  const lines = input.lines.map((l) => ({ head: l.head, amount: r2(num(l.amount)), narr: l.narr.trim() }));
  if (lines.some((l) => !headOf(db, l.head))) throw new FieldError("lines", "Select an account head on every line");
  if (lines.some((l) => !(l.amount > 0) || l.amount > MAX)) throw new FieldError("lines", "Every line needs an amount greater than zero");
  if (input.narration.length > 500 || lines.some((l) => l.narr.length > 200)) throw new FieldError("narration", "Narration is too long");
  const total = r2(lines.reduce((a, l) => a + l.amount, 0));
  if (!total) throw new FieldError("lines", "Enter an amount");
  if (!rcpt && acctBal(db, acc.id) < total) throw new FieldError("accountId", `Insufficient balance in ${acc.name} (${inr2(acctBal(db, acc.id))})`);
  const v: Voucher = {
    id: uid(), no: (rcpt ? "RV" : "PV") + nextSeq(db, "voucher", 4), type: rcpt ? "Receipt" : "Payment",
    date: input.date, accountId: acc.id, narration: input.narration, lines, total,
  };
  db.vouchers.push(v);
  addTxn(db, {
    date: input.date, accountId: acc.id, dir: rcpt ? "in" : "out", amount: total, type: rcpt ? "Voucher Receipt" : "Voucher Payment", ref: v.no,
    narration: input.narration || lines.map((l) => headOf(db, l.head)?.[1]).join(", "), voucher: v.id,
  });
  return v;
}

/** Why a voucher cannot be reversed right now, or "" when it can. */
export function reverseBlock(db: DB, v: Voucher): string {
  if (v.reversed) return "This voucher is already reversed";
  if (v.type === "Receipt" && acctBal(db, v.accountId) < v.total) return "Insufficient balance to reverse this receipt";
  return "";
}

export function reverseVoucher(db: DB, id: string) {
  requirePerm(db, "finance.post");
  const v = db.vouchers.find((x) => x.id === id);
  if (!v) throw new Error("Voucher not found");
  const why = reverseBlock(db, v);
  if (why) throw new Error(why);
  v.reversed = true;
  addTxn(db, { accountId: v.accountId, dir: v.type === "Receipt" ? "out" : "in", amount: v.total, type: "Voucher Reversal", ref: v.no, narration: "Reversal of " + v.no });
}

/* ------------------------------------------------------------------ transfer */
export interface TransferInput {
  from: string;
  to: string;
  amount: string;
  date: string;
  narration: string;
}
export function postTransfer(db: DB, input: TransferInput): number {
  requirePerm(db, "finance.post");
  const from = accountOf(db, input.from);
  const to = accountOf(db, input.to);
  if (!from) throw new FieldError("from", "Select both accounts");
  if (!to) throw new FieldError("to", "Select both accounts");
  if (from.id === to.id) throw new FieldError("to", "Pick two different accounts");
  const amt = r2(num(input.amount));
  if (!(amt > 0) || amt > MAX) throw new FieldError("amount", "Enter a transfer amount greater than zero");
  if (!validDate(input.date, db.businessDate)) throw new FieldError("date", "Enter a valid date (not in the future)");
  if (input.narration.length > 300) throw new FieldError("narration", "Narration is too long");
  if (acctBal(db, from.id) < amt) throw new FieldError("amount", `Insufficient balance in ${from.name} (${inr2(acctBal(db, from.id))})`);
  const ref = "TRF" + nextSeq(db, "trf", 4);
  const narration = input.narration || `${from.name} → ${to.name}`;
  addTxn(db, { date: input.date, accountId: from.id, dir: "out", amount: amt, type: "Transfer", ref, narration });
  addTxn(db, { date: input.date, accountId: to.id, dir: "in", amount: amt, type: "Transfer", ref, narration });
  return amt;
}

/* ------------------------------------------------------------------ accounts */
export interface AccountInput {
  name: string;
  kind: string;
  branchId: string;
  accNo: string;
  opening: string;
}
export function saveAccount(db: DB, input: AccountInput, editId?: string) {
  requirePerm(db, "finance.post");
  const name = input.name.trim();
  const accNo = input.accNo.trim();
  if (name.length < 2 || name.length > 60) throw new FieldError("name", "Account name must be 2 to 60 characters");
  if (db.accounts.some((x) => x.id !== editId && x.name.toLowerCase() === name.toLowerCase())) throw new FieldError("name", "An account with this name already exists");
  if (!db.branches.some((b) => b.id === input.branchId)) throw new FieldError("branchId", "Select a branch");
  if (accNo.length > 30) throw new FieldError("accNo", "Account number is too long");
  if (editId) {
    const a = accountOf(db, editId);
    if (!a) throw new Error("Account not found");
    Object.assign(a, { name, kind: input.kind, branchId: input.branchId, accNo });
    return;
  }
  const raw = input.opening.trim();
  const op = num(raw);
  if ((raw !== "" && !isFinite(Number(raw))) || op < 0 || op > MAX) throw new FieldError("opening", "Opening balance must be between 0 and 1,00,000,00,000");
  db.accounts.push({ id: uid(), name, kind: input.kind, branchId: input.branchId, accNo, opening: op, active: true });
}

export function toggleAccount(db: DB, id: string) {
  requirePerm(db, "finance.post");
  const a = accountOf(db, id);
  if (!a) throw new Error("Account not found");
  if (a.active && acctBal(db, a.id) !== 0) throw new Error("Balance must be ₹0 before disabling – transfer the money first");
  a.active = !a.active;
}

/** Validates the actual balance entered for an adjustment and returns the difference to post (0 when none). */
export function adjustmentDiff(db: DB, id: string, actual: string): number {
  const raw = actual.trim();
  const nb = r2(num(raw));
  if (raw === "" || !isFinite(Number(raw)) || nb < 0 || nb > MAX) throw new FieldError("actual", "Enter an actual balance between 0 and 1,00,000,00,000");
  return r2(nb - acctBal(db, id));
}
export function adjustBalance(db: DB, id: string, actual: string, reason: string): number {
  requirePerm(db, "finance.post");
  const diff = adjustmentDiff(db, id, actual);
  if (!diff) throw new FieldError("actual", "No difference between the book balance and the actual balance");
  const why = reason.trim();
  if (!why) throw new FieldError("reason", "Enter a reason");
  if (why.length > 200) throw new FieldError("reason", "Reason is too long (maximum 200 characters)");
  addTxn(db, { accountId: id, dir: diff > 0 ? "in" : "out", amount: Math.abs(diff), type: "Adjustment", ref: "ADJ", narration: why });
  return diff;
}

export function addHead(db: DB, code: string, name: string, type: string) {
  requirePerm(db, "finance.post");
  const c = code.trim();
  const n = name.trim();
  if (!c) throw new FieldError("code", "Code is required");
  if (!n) throw new FieldError("name", "Name is required");
  if (c.length > 12) throw new FieldError("code", "Code is too long (maximum 12)");
  if (n.length > 80) throw new FieldError("name", "Name is too long (maximum 80)");
  if (db.heads.some((h) => h[0] === c)) throw new FieldError("code", "A head with this code already exists");
  if (db.heads.some((h) => h[1].toLowerCase() === n.toLowerCase())) throw new FieldError("name", "A head with this name already exists");
  db.heads.push([c, n, type]);
}

/* ------------------------------------------------------------------ forecast */
export function forecast(db: DB, y: number, m: number, branchId: string) {
  const ms = `${y}-${String(m).padStart(2, "0")}`;
  const from = ms + "-01";
  const to = ms + "-31";
  const P = db.policy;
  const inRange = (d: string) => d >= from && d <= to;
  const loans = db.loans.filter((l) => (!branchId || l.branchId === branchId) && l.status !== "Voided");
  const expInt = loans.reduce((a, l) => a + l.schedule.filter((s) => inRange(s.due)).reduce((q, s) => q + s.interest, 0), 0);
  const pays = db.payments.filter((x) => inRange(x.date) && (!branchId || db.loans.find((l) => l.id === x.loanId)?.branchId === branchId));
  const actInt = pays.reduce((a, x) => a + x.interest + x.penalty, 0);
  const feeInc = loans.filter((l) => inRange(l.disbDate)).reduce((a, l) => a + l.pf + (P.insurance === "Income" ? l.ins : 0) + (P.gstFees === "Income" ? l.gst || 0 : 0), 0);
  const live = db.vouchers.filter((v) => !v.reversed && inRange(v.date));
  const vInc = live
    .filter((v) => v.type === "Receipt")
    .reduce((a, v) => a + v.lines.filter((l) => headOf(db, l.head)?.[2] === "Income").reduce((q, l) => q + l.amount, 0), 0);
  const staffRows = db.staff
    .filter((s) => s.active && (!branchId || s.branchId === branchId))
    .map((s) => {
      const present = Object.entries(db.attendance)
        .filter(([k, v]) => k.startsWith(s.id + "|" + ms) && (v.status === "Present" || v.status === "HalfDay"))
        .reduce((a, [, v]) => a + (v.status === "HalfDay" ? 0.5 : 1), 0);
      return { staff: s, present, expected: Math.round((s.ctc * present) / 26) };
    });
  const salPaid = live.filter((v) => v.type === "Payment").reduce((a, v) => a + v.lines.filter((l) => l.head === "5001").reduce((q, l) => q + l.amount, 0), 0);
  const expSal = staffRows.reduce((a, r) => a + r.expected, 0);
  const expByHead = new Map<string, number>();
  live.filter((v) => v.type === "Payment").forEach((v) =>
    v.lines.forEach((l) => {
      const h = headOf(db, l.head);
      if (h && h[2] === "Expense") expByHead.set(h[1], (expByHead.get(h[1]) ?? 0) + l.amount);
    }),
  );
  const expenseHeads = [...expByHead.entries()];
  const actExp = expenseHeads.reduce((a, [, v]) => a + v, 0);
  const t = db.businessDate;
  const horizon = addDays(t, 30);
  const next30 = activeLoans(db).reduce((a, l) => a + l.schedule.filter((s) => !instDone(s) && s.due > t && s.due <= horizon).reduce((q, s) => q + instOwed(s), 0), 0);
  const atRisk = activeLoans(db).reduce((a, l) => {
    const st = loanStats(db, l);
    return st.odDays > 30 ? a + st.out : a;
  }, 0);
  const history = Array.from({ length: 12 }, (_, idx) => {
    const key = fd(new Date(Date.UTC(y, m - 1 - (11 - idx), 1))).slice(0, 7);
    const income =
      db.payments.filter((x) => x.date.startsWith(key)).reduce((a, x) => a + x.interest + x.penalty, 0) +
      db.vouchers.filter((v) => v.type === "Receipt" && !v.reversed && v.date.startsWith(key)).reduce((a, v) => a + v.total, 0);
    const expense = db.vouchers.filter((v) => v.type === "Payment" && !v.reversed && v.date.startsWith(key)).reduce((a, v) => a + v.total, 0);
    return { key, income, expense };
  });
  return {
    expInt, actInt, feeInc, vInc, expIncome: expInt, actIncome: actInt + feeInc + vInc,
    staffRows, salPaid, expSal, expenseHeads, actExp, expExp: expSal, next30, atRisk, history,
  };
}
