/* Loan engine and ledger rules.
   Pure functions over a DB: read helpers take `db`, mutators take a *draft* (use inside store.update). */
import type { DB, Frequency, InterestMethod, InterestModel, Loan, Payment, ScheduleRow } from "./types";
import { addDays, daysBetween, dshow, money, num, pd, uid } from "./utils";
import { backDateProblem } from "./domain/policy-rules";

export const FREQ: Record<Frequency, { n: number; days: number; label: string }> = {
  Weekly: { n: 52, days: 7, label: "week" },
  Fortnightly: { n: 26, days: 14, label: "fortnight" },
  Monthly: { n: 12, days: 30, label: "month" },
};

export function addPeriod(s: string, freq: Frequency, k: number): string {
  k = Math.max(-2400, Math.min(2400, Math.round(Number(k)) || 0));
  if (!FREQ[freq]) freq = "Monthly";
  if (freq === "Monthly") {
    // clamp to the last day of the target month (31 Jan + 1 month = 28/29 Feb, not 3 Mar)
    const d = pd(s);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + k);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return d.toISOString().slice(0, 10);
  }
  return addDays(s, FREQ[freq].days * k);
}

/* ------------------------------------------------------------------ lookups */
export const memberOf = (db: DB, id: string) => db.members.find((m) => m.id === id);
export const memberName = (db: DB, id: string) => memberOf(db, id)?.name ?? "—";
export const branchName = (db: DB, id: string) => db.branches.find((b) => b.id === id)?.name ?? "—";
export const staffName = (db: DB, id: string) => db.staff.find((b) => b.id === id)?.name ?? "—";
export const groupName = (db: DB, id: string) => db.groups.find((b) => b.id === id)?.name ?? "—";
export const accountOf = (db: DB, id: string) => db.accounts.find((a) => a.id === id);
export const activeLoans = (db: DB) => db.loans.filter((l) => l.status === "Active");
export const loanOf = (db: DB, id: string) => db.loans.find((l) => l.id === id);

export function nextSeq(db: DB, key: string, pad = 5) {
  db.seq[key] = (db.seq[key] || 0) + 1;
  return String(db.seq[key]).padStart(pad, "0");
}

/* ------------------------------------------------------------------ pricing */
export interface LoanTerms {
  amount: unknown;
  rate: unknown;
  freq?: Frequency;
  tenure: unknown;
  method?: InterestMethod;
  model?: InterestModel;
  pf?: unknown;
  ins?: unknown;
  gst?: unknown;
  disbDate?: string;
  firstEmi?: string;
}
export interface LoanQuote {
  schedule: ScheduleRow[];
  emi: number;
  totalInt: number;
  pf: number;
  ins: number;
  gst: number;
  net: number;
  advInt: number;
  totalPayable: number;
}

/** Builds the repayment schedule and the fee / net-disbursement breakdown for a set of loan terms. */
export function calcLoan(db: DB, p: LoanTerms): LoanQuote {
  const amount = num(p.amount);
  const n = Math.min(1200, Math.max(1, Math.round(num(p.tenure))));
  const rate = Math.max(0, num(p.rate));
  const freq: Frequency = p.freq && FREQ[p.freq] ? p.freq : "Weekly";
  const ppy = FREQ[freq].n;
  const method = p.method || "Flat";
  const model = p.model || "Standard";
  const pf = money((amount * num(p.pf)) / 100);
  const ins = money((amount * num(p.ins)) / 100);
  const gst = money((pf * num(p.gst)) / 100);
  const sched: ScheduleRow[] = [];
  let totalInt = 0;
  const disb = p.disbDate || db.businessDate;
  const first = p.firstEmi || addPeriod(disb, freq, 1);
  if (!(amount > 0)) return { schedule: [], emi: 0, totalInt: 0, pf, ins, gst, net: 0, advInt: 0, totalPayable: 0 };

  if (method === "Reducing") {
    const r = rate / 100 / ppy;
    let emi = r ? (amount * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : amount / n;
    if (!isFinite(emi)) emi = amount / n;
    let bal = amount;
    for (let i = 1; i <= n; i++) {
      const int = money(bal * r);
      let pr = i === n ? bal : money(emi) - int;
      if (pr > bal) pr = bal;
      sched.push({ n: i, due: addPeriod(first, freq, i - 1), principal: pr, interest: int, total: 0, paidP: 0, paidI: 0 });
      bal -= pr;
      totalInt += int;
    }
  } else {
    totalInt = money(((amount * rate) / 100 * n) / ppy);
    let pRem = amount;
    let iRem = totalInt;
    for (let i = 1; i <= n; i++) {
      const pr = i === n ? pRem : Math.min(pRem, money(amount / n)); // never overshoot on tiny amounts
      const int = i === n ? iRem : Math.min(iRem, money(totalInt / n));
      sched.push({ n: i, due: addPeriod(first, freq, i - 1), principal: pr, interest: int, total: 0, paidP: 0, paidI: 0 });
      pRem -= pr;
      iRem -= int;
    }
  }

  // Optional policy: move EMI dates that land on a Sunday.
  const rule = db.policy?.sundayRule;
  if (rule === "Next" || rule === "Prev") sched.forEach((s) => { if (pd(s.due).getUTCDay() === 0) s.due = addDays(s.due, rule === "Next" ? 1 : -1); });

  let advInt = 0;
  if (model === "Cut") {
    // interest is deducted from the disbursement instead of being collected with each EMI
    advInt = totalInt;
    sched.forEach((s) => (s.interest = 0));
  }
  if (model === "Front") {
    // broken-period interest between disbursement and a late first EMI goes into the first instalment
    const broken = daysBetween(disb, first) - FREQ[freq].days;
    if (broken > 0 && sched.length) {
      const ex = money(((amount * rate) / 100 / 365) * broken);
      sched[0].interest += ex;
      totalInt += ex;
    }
  }
  sched.forEach((s) => (s.total = s.principal + s.interest));
  const net = amount - pf - ins - gst - advInt;
  return {
    schedule: sched,
    emi: sched[0] ? sched[0].total : 0,
    totalInt: model === "Cut" ? advInt : totalInt,
    pf, ins, gst, net, advInt,
    totalPayable: sched.reduce((a, s) => a + s.total, 0) + advInt,
  };
}

/* -------------------------------------------------------------- loan status */
export const instOwed = (s: ScheduleRow) => s.principal - s.paidP + (s.interest - s.paidI);
export const instDone = (s: ScheduleRow) => instOwed(s) <= 0;

export interface LoanStats {
  out: number;
  outInt: number;
  overdue: number;
  odDays: number;
  overdueCnt: number;
  paidCnt: number;
  next?: ScheduleRow;
  total: number;
  paidTotal: number;
  dueUpTo: (date: string) => number;
}
export function loanStats(db: DB, l: Pick<Loan, "schedule">, asOf?: string): LoanStats {
  const date = asOf || db.businessDate;
  const sc = l.schedule;
  const overdueInst = sc.filter((s) => !instDone(s) && s.due < date);
  return {
    out: sc.reduce((a, s) => a + s.principal - s.paidP, 0),
    outInt: sc.reduce((a, s) => a + s.interest - s.paidI, 0),
    overdue: overdueInst.reduce((a, s) => a + instOwed(s), 0),
    odDays: overdueInst.length ? daysBetween(overdueInst[0].due, date) : 0,
    overdueCnt: overdueInst.length,
    paidCnt: sc.filter(instDone).length,
    next: sc.find((s) => !instDone(s)),
    total: sc.length,
    paidTotal: sc.reduce((a, s) => a + s.paidP + s.paidI, 0),
    dueUpTo: (d) => sc.filter((s) => !instDone(s) && s.due <= d).reduce((a, s) => a + instOwed(s), 0),
  };
}

/* -------------------------------------------------------------- allocation */
/** Applies money to the earliest unpaid instalments (interest first, then principal). Mutates the loan draft. */
export function allocate(db: DB, l: Loan, amount: number, onlyUpTo?: string | null, payDate?: string) {
  let left = amount, p = 0, i = 0, regular = 0, arrear = 0, advance = 0;
  const on = payDate || db.businessDate;
  for (const s of l.schedule) {
    if (left <= 0) break;
    if (instDone(s)) continue;
    if (onlyUpTo && s.due > onlyUpTo) break;
    const ci = Math.min(left, s.interest - s.paidI);
    s.paidI += ci; left -= ci; i += ci;
    const cp = Math.min(left, s.principal - s.paidP);
    s.paidP += cp; left -= cp; p += cp;
    const got = ci + cp;
    if (s.due === on) regular += got; else if (s.due < on) arrear += got; else advance += got;
    if (instDone(s)) s.paidOn = on;
  }
  return { p, i, left, regular, arrear, advance };
}

/** Splits a stored payment into regular / arrear / advance / closed (older records count as regular). */
export function payCls(p: Payment) {
  if (p.type === "FullClosure") return { regular: 0, arrear: 0, advance: 0, closed: p.principal + p.interest };
  if (p.regular === undefined) return { regular: p.principal + p.interest, arrear: 0, advance: 0, closed: 0 };
  return { regular: p.regular, arrear: p.arrear ?? 0, advance: p.advance ?? 0, closed: 0 };
}

/* ------------------------------------------------------------------ ledger */
export function acctBal(db: DB, id: string, upToDate?: string) {
  const a = accountOf(db, id);
  if (!a) return 0;
  return db.txns.filter((t) => t.accountId === id && (!upToDate || t.date <= upToDate)).reduce((b, t) => b + (t.dir === "in" ? t.amount : -t.amount), num(a.opening));
}
export function addTxn(db: DB, t: Omit<Txn, "id" | "date"> & { date?: string }) {
  const on = t.date ?? db.businessDate;
  if (db.closedThrough && on <= db.closedThrough) throw new Error(`The books are closed through ${dshow(db.closedThrough)}: nothing can be posted on ${dshow(on)}. An Admin can reopen the period.`);
  db.txns.push({ id: uid(), date: db.businessDate, ...t } as Txn);
}
type Txn = DB["txns"][number];

export interface PaymentInput {
  amount: unknown;
  penalty?: unknown;
  type?: string;
  accountId: string;
  date?: string;
  mode?: string;
}
/** Records a repayment: validates, allocates to the schedule, posts the receipt and the cash entry. Throws on invalid input. */
export function recordPayment(db: DB, l: Loan, o: PaymentInput): Payment {
  const amt = money(num(o.amount));
  const pen = money(num(o.penalty));
  const st = loanStats(db, l);
  if (l.status !== "Active") throw new Error(`Payments can only be recorded on an active loan (this loan is ${String(l.status).toLowerCase()})`);
  if (amt < 0 || pen < 0) throw new Error("Amounts cannot be negative");
  if (amt + pen <= 0) throw new Error("Enter an amount greater than zero");
  if (pen > 1e9) throw new Error("Penalty amount is too large");
  if (amt > st.out + st.outInt) throw new Error("Amount exceeds total payable on this loan");
  if (!o.accountId) throw new Error("Select a cash / bank account");
  const acc = accountOf(db, o.accountId);
  if (!acc || acc.active === false) throw new Error("Select a valid cash / bank account");
  if (o.date && (isNaN(+pd(o.date)) || o.date > db.businessDate || (l.disbDate && o.date < l.disbDate)))
    throw new Error("Payment date must be between the disbursement date and today");
  const date = o.date || db.businessDate;
  const old = backDateProblem(db, date, "Payment date");
  if (old) throw new Error(old);
  const r = allocate(db, l, amt, null, date);
  const pay: Payment = {
    id: uid(),
    receipt: "MFR" + db.businessDate.slice(2, 4) + db.businessDate.slice(5, 7) + nextSeq(db, "receipt"),
    loanId: l.id, memberId: l.memberId, date, type: o.type || "EMI",
    principal: r.p, interest: r.i, penalty: pen, regular: r.regular, arrear: r.arrear, advance: r.advance,
    total: r.p + r.i + pen, mode: o.mode || acc.kind, accountId: o.accountId, by: db.user.name,
  };
  db.payments.push(pay);
  addTxn(db, { date, accountId: o.accountId, dir: "in", amount: pay.total, type: "MFI EMI", ref: pay.receipt, narration: `${l.no} ${memberName(db, l.memberId)}` });
  if (l.schedule.every(instDone)) { l.status = "Closed"; l.closedOn = date; }
  return pay;
}
