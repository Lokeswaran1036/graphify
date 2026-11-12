/* Gold loan engine: pure functions over the DB. Reads take `db`; mutators take a draft (use inside store.update).
   Money moves only through addTxn against db.accounts. Faithful port of the legacy pages6.js rules. */
import { requirePerm } from "@/lib/permissions";
import type { DB } from "@/lib/types";
import { acctBal, accountOf, addPeriod, addTxn, memberOf } from "@/lib/engine";
import { addDays, daysBetween, inr, inr2, isIso, money, num, uid } from "@/lib/utils";
import type {
  Dues, EmiAlloc, EmiRow, GoldAuction, GoldBatch, GoldDB, GoldItem, GoldLoan, GoldNotice, GoldPayment, GoldPayType, GoldProduct, GoldRate, GoldScheme,
} from "./types";

/* ------------------------------------------------------------------ constants */
export const PURITIES = ["24", "22", "20", "18"] as const;
export const MODES = ["Cash", "UPI / GPay / PhonePe", "Bank Transfer", "Cheque", "NEFT", "RTGS"];
export const modeKinds = (m: string) => (m === "Cash" ? ["Cash", "Petty"] : ["Bank"]);
export const ITEM_TYPES_DEFAULT = ["Necklace / Chain", "Bangles", "Earrings", "Ring", "Amulet", "Coin / Bar", "Pendant", "Bracelet", "Watch", "Other"];
export const ROUND_OPTS = ["Round (nearest 0.01)", "Round (nearest ₹1)", "Round up (₹1)", "Round down (₹1)"];
export const INT_TYPES = ["Flat Monthly", "Daily", "Weekly", "Bi-Weekly", "Monthly (30 days)", "Quarterly", "Half-Yearly", "Yearly"];
export const CALC_TYPES = ["Flat (on original principal)", "Reducing (on outstanding principal)"];
export const DAY_COUNTS = ["Strict (exact calendar days)", "Actual/365 (exact days, 365-day year)"];
export const SLAB_MODES = ["Current — use rate of current slab only", "Cumulative — each slab at its own rate"];
export const PAY_LABEL: Record<GoldPayType, string> = {
  InterestOnly: "Interest Only", PartPayment: "Part Payment", FullRedemption: "Full Redemption (Close Loan)",
  EMI: "EMI Payment", Foreclosure: "Foreclosure", Auction: "Auction Recovery",
};
const PAY_TXN: Record<GoldPayType, string> = {
  InterestOnly: "Gold Interest Received", PartPayment: "Gold Part Payment Received", EMI: "Gold EMI Received",
  FullRedemption: "Gold Pre-Closure Receipts", Foreclosure: "Gold Pre-Closure Receipts", Auction: "Gold Auction Receipts",
};

/* ------------------------------------------------------------------ state */
export const hasGold = (db: DB) => !!(db.gold as GoldDB | undefined)?.seeded;
/** The gold collection of a database that has been through `ensureGold`. */
export const gold = (db: DB) => db.gold as GoldDB;
export const productsOf = (db: DB): GoldProduct[] => gold(db).products ?? [];
export const productById = (db: DB, id: string) => productsOf(db).find((p) => p.id === id);

export interface ProductInput { id?: string; name: string; schemeId: string; amountPerGram: number; maxAmount: number; tenureDays: number; active: boolean }
export function saveProduct(d: DB, i: ProductInput): GoldProduct {
  requirePerm(d, "gold.config");
  const g = ensureGold(d);
  const name = i.name.trim();
  if (name.length < 2 || name.length > 40) throw new Error("Product name must be 2 to 40 characters");
  const sc = schemeById(d, i.schemeId);
  if (!sc) throw new Error("Select the scheme this product uses");
  const days = Math.round(num(i.tenureDays));
  if (!(days >= 1 && days <= 1830)) throw new Error("Tenure must be between 1 and 1830 days");
  if (days < num(sc.minDays) || (num(sc.maxDays) && days > num(sc.maxDays))) throw new Error(`Tenure must fit the scheme: ${sc.minDays} to ${sc.maxDays} days`);
  if (num(i.amountPerGram) < 0 || num(i.maxAmount) < 0) throw new Error("Amounts cannot be negative");
  if (!(num(i.amountPerGram) > 0 || num(i.maxAmount) > 0)) throw new Error("Set a per-gram limit, a maximum amount, or both");
  const list = (g.products ??= []);
  if (list.some((p) => p.id !== i.id && p.name.toLowerCase() === name.toLowerCase())) throw new Error("Another product has this name");
  const row: GoldProduct = { id: i.id ?? uid(), name, schemeId: i.schemeId, amountPerGram: money(num(i.amountPerGram)), maxAmount: money(num(i.maxAmount)), tenureDays: days, active: i.active };
  const at = list.findIndex((p) => p.id === row.id);
  if (at >= 0) list[at] = row;
  else list.push(row);
  return row;
}
export function deleteProduct(d: DB, id: string) {
  requirePerm(d, "gold.config");
  const g = ensureGold(d);
  if (g.loans.some((l) => l.productId === id)) throw new Error("Loans were written under this product: disable it instead of deleting");
  g.products = (g.products ?? []).filter((p) => p.id !== id);
}

export const newScheme = (): GoldScheme => ({
  id: uid(), name: "", desc: "", rate: 12, type: INT_TYPES[0], calc: CALC_TYPES[0], dayCount: DAY_COUNTS[0], rounding: ROUND_OPTS[0],
  minInt: "", slabOn: false, slabMode: SLAB_MODES[0], slabs: [], preClosePct: 0, lockIn: 0, ltv: 75, minAmt: 1000, maxAmt: 1000000,
  minDays: 30, maxDays: 365, penalty: 24, grace: 0, pf: 0, pfType: "% of Loan", allowEmi: false, active: true,
});

/** Creates the gold collection with its seed data on first use (call inside `update`). Returns the collection. */
export function ensureGold(d: DB): GoldDB {
  if (!d.gold) {
    const fresh: GoldDB = {
      seq: {}, rates: [], itemTypes: [], schemes: [], banks: [], loans: [], payments: [], batches: [], fcls: [], auctions: [], notices: [],
      settings: { maxLtv: 85, defaultLtv: 75, auctionDays: 90 },
    };
    d.gold = fresh;
  }
  const g = d.gold as GoldDB;
  if (!g.seeded) {
    g.seeded = true;
    seedGold(d, g);
  }
  return g;
}

export function goldSeq(d: DB, key: string, pad: number, pre = "") {
  const g = gold(d);
  g.seq[key] = (g.seq[key] || 0) + 1;
  return pre + String(g.seq[key]).padStart(pad, "0");
}
const yr = (db: DB) => db.businessDate.slice(0, 4);
export const receiptNo = (d: DB) => goldSeq(d, "receipt", 5, `RC-${yr(d)}-`);

/* ------------------------------------------------------------------ lookups */
export const loanById = (db: DB, id: string) => gold(db).loans.find((l) => l.id === id);
export const schemeById = (db: DB, id: string) => gold(db).schemes.find((s) => s.id === id);
export const schemeOf = (db: DB, l: GoldLoan) => schemeById(db, l.schemeId);
export const bankById = (db: DB, id: string) => gold(db).banks.find((b) => b.id === id);
export const activeG = (db: DB) => gold(db).loans.filter((l) => l.status === "Active");
export const activeBatchOf = (db: DB, l: GoldLoan): GoldBatch | undefined =>
  l.batchId ? gold(db).batches.find((b) => b.id === l.batchId && (b.status === "Active" || b.status === "Initiated")) : undefined;
export const itemTypes = (db: DB) => gold(db).itemTypes.slice().sort((a, b) => a.sort - b.sort);
export const monthsBetween = (a: string, b: string) => Math.max(1, Math.round(daysBetween(a, b) / 30.4375));
export const ratio = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);
export const totalLoanAmt = (l: GoldLoan) => l.amount + l.topups.reduce((a, t) => a + t.amount, 0);
export const itemsWeight = (items: { net: number }[]) => items.reduce((a, i) => a + num(i.net), 0);
export const memAddr = (m: { address?: string; city?: string }) => [m.address, m.city].filter(Boolean).join(", ");

/** Active accounts that can take a payment of this mode. */
export const accountsFor = (db: DB, mode: string) => db.accounts.filter((a) => a.active && modeKinds(mode).includes(a.kind));
export function defaultAccount(db: DB, mode: string, branchId?: string) {
  const l = accountsFor(db, mode);
  return (l.find((a) => a.isDefault && (!branchId || a.branchId === branchId)) ?? l.find((a) => !branchId || a.branchId === branchId) ?? l[0])?.id ?? "";
}

/* ------------------------------------------------------------------ valuation */
export function rateRow(db: DB): GoldRate {
  const r = gold(db).rates.slice().sort((a, b) => a.date.localeCompare(b.date));
  return r[r.length - 1] ?? { c24: 0, c22: 0, c20: 0, c18: 0, date: "" };
}
type RateKey = "c24" | "c22" | "c20" | "c18";
export function purRate(db: DB, p: string, row: GoldRate = rateRow(db)) {
  return num(row[("c" + p) as RateKey]) || (num(row.c24) * num(p)) / 24;
}
/** Market value of items; `f22` overrides the 22ct rate (rate at pledge) and scales the other purities. */
export function valueOfItems(db: DB, items: { net: number; purity: string }[], row: GoldRate = rateRow(db), f22?: unknown) {
  let f = 1;
  if (f22 && num(f22) > 0 && purRate(db, "22", row) > 0) f = num(f22) / purRate(db, "22", row);
  return money(items.reduce((a, i) => a + num(i.net) * purRate(db, i.purity, row) * f, 0));
}
export const valueNow = (db: DB, l: GoldLoan) => valueOfItems(db, l.items, rateRow(db));
/** Rate per gram stored with an item, or derived from the pledge rate. */
export const itemRate = (db: DB, l: GoldLoan, i: GoldItem) => i.rate || (l.pledgeRate * purRate(db, i.purity)) / (purRate(db, "22") || 1);

/* ------------------------------------------------------------------ loan engine */
export const outP = (l: GoldLoan) => l.ev.reduce((a, e) => a + e.a, 0);
export const payList = (db: DB, l: GoldLoan) => gold(db).payments.filter((p) => p.loanId === l.id && !p.reversed);
export const sumLoanPay = (db: DB, l: GoldLoan, k: "principal" | "interest" | "penalty") => payList(db, l).reduce((a, p) => a + (p[k] || 0), 0);
export const lastTxDate = (db: DB, l: GoldLoan) => [l.date, ...l.ev.map((e) => e.d), ...payList(db, l).map((p) => p.date)].sort().pop() as string;

interface Seg { bal: number; a: string; b: string }
function segs(l: GoldLoan, from: string, to: string, orig: boolean): Seg[] {
  const evs = l.ev.slice().sort((a, b) => a.d.localeCompare(b.d));
  const out: Seg[] = [];
  let bal = 0;
  for (let i = 0; i < evs.length; i++) {
    bal += orig && evs[i].a < 0 ? 0 : evs[i].a;
    const s = evs[i].d > from ? evs[i].d : from;
    const e0 = i + 1 < evs.length ? evs[i + 1].d : to;
    const e = e0 < to ? e0 : to;
    if (s < e && bal > 0) out.push({ bal, a: s, b: e });
  }
  return out;
}
const rnd = (sc: GoldScheme | undefined, x: number) => {
  const m = sc?.rounding || ROUND_OPTS[0];
  return m.startsWith("Round up") ? Math.ceil(x - 1e-9) : m.startsWith("Round down") ? Math.floor(x + 1e-9) : Math.round(x);
};

/** Total interest accrued from the loan date to `asOf` (before subtracting interest already paid). */
export function intAccrued(db: DB, l: GoldLoan, asOf: string) {
  if (l.emi) return 0;
  const sc = schemeOf(db, l);
  const basis = (sc?.dayCount || "").includes("365") ? 365 : 360;
  const orig = (sc?.calc || CALC_TYPES[0]).startsWith("Flat");
  const slabs = sc?.slabOn ? (sc.slabs || []).filter((s) => s.on) : [];
  const cum = (sc?.slabMode || "").startsWith("Cumulative");
  let tot = 0;
  segs(l, l.date, asOf, orig).forEach((sg) => {
    const days = daysBetween(sg.a, sg.b);
    if (slabs.length && cum) {
      const a0 = daysBetween(l.date, sg.a);
      const a1 = daysBetween(l.date, sg.b);
      let cov = 0;
      slabs.forEach((s) => {
        const ov = Math.max(0, Math.min(a1, num(s.to) + 1) - Math.max(a0, num(s.from)));
        cov += ov;
        tot += ((sg.bal * num(s.rate)) / 100 / basis) * ov;
      });
      tot += ((sg.bal * num(l.rate)) / 100 / basis) * Math.max(0, days - cov);
    } else {
      let r = num(l.rate);
      if (slabs.length) {
        const age = daysBetween(l.date, asOf);
        const s = slabs.find((x) => age >= num(x.from) && age <= num(x.to));
        if (s) r = num(s.rate);
      }
      tot += ((sg.bal * r) / 100 / basis) * days;
    }
  });
  let A = Math.round(rnd(sc, tot));
  if (num(sc?.minInt) > 0 && l.status === "Active") A = Math.max(A, num(sc?.minInt));
  return A;
}

export function fclCharge(db: DB, l: GoldLoan, asOf: string) {
  const sc = schemeOf(db, l);
  if (!sc || !num(sc.preClosePct) || asOf >= l.due) return 0;
  const age = daysBetween(l.date, asOf);
  if (num(sc.lockIn) > 0 && age > num(sc.lockIn)) return 0;
  return money((outP(l) * num(sc.preClosePct)) / 100);
}

/** Principal, interest, penalty and total payable as of a date (default: the business date). */
export function dues(db: DB, l: GoldLoan, asOfIn: string = db.businessDate): Dues {
  // policy: when "recalculate interest to the payment date" is off, interest always runs to today
  const asOf = db.policy.goldRecalcInterest === false ? db.businessDate : asOfIn;
  const sc = schemeOf(db, l);
  const grace = num(sc?.grace);
  const P = outP(l);
  const age = Math.max(0, daysBetween(l.date, asOf));
  const paidI = sumLoanPay(db, l, "interest");
  const paidPen = sumLoanPay(db, l, "penalty");
  let I: number;
  let penAcc = 0;
  let odDays: number;
  let od = 0;
  if (l.emi) {
    const rows = l.emi.sched;
    I = Math.max(0, rows.filter((r) => r.due <= asOf).reduce((a, r) => a + r.i - r.paidI, 0));
    const unpaid = rows.filter((r) => r.p - r.paidP + (r.i - r.paidI) > 0);
    od = rows.filter((r) => r.due < asOf).reduce((a, r) => a + (r.p - r.paidP) + (r.i - r.paidI), 0);
    odDays = unpaid[0] ? daysBetween(unpaid[0].due, asOf) : 0;
    unpaid.forEach((r) => {
      const dd = daysBetween(addDays(r.due, grace), asOf);
      if (dd > 0) penAcc += ((((r.p - r.paidP) + (r.i - r.paidI)) * num(l.penaltyRate)) / 100 / 360) * dd;
    });
  } else {
    I = Math.max(0, intAccrued(db, l, asOf) - paidI);
    odDays = daysBetween(l.due, asOf);
    const ps = addDays(l.due, grace);
    if (asOf > ps) segs(l, ps, asOf, false).forEach((sg) => { penAcc += ((sg.bal * num(l.penaltyRate)) / 100 / 360) * daysBetween(sg.a, sg.b); });
  }
  if (l.status !== "Active") I = 0;
  const pen = l.status === "Active" ? Math.max(0, Math.round(penAcc) - paidPen) : 0;
  const matured = l.status === "Active" && odDays > 0;
  if (!l.emi && matured) od = P + I + pen;
  else if (l.emi) od = od + pen;
  return { P, I, pen, fcl: fclCharge(db, l, asOf), total: P + I + pen, age, odDays, od: l.status === "Active" ? od : 0, overdue: matured, odNow: l.status === "Active" && odDays > 0 };
}

export const curLtv = (db: DB, l: GoldLoan) => {
  const v = valueNow(db, l);
  return v ? ratio(outP(l), v) : 0;
};
export type Tone = "success" | "warning" | "danger" | "info";
export const ltvBand = (v: number): { label: string; range: string; tone: Tone } =>
  v > 90 ? { label: "Critical", range: ">90%", tone: "danger" } : v > 75 ? { label: "Warning", range: "75–90%", tone: "warning" } : v > 60 ? { label: "Caution", range: "60–75%", tone: "info" } : { label: "Safe", range: "<60%", tone: "success" };
export const odBucket = (d: number) => (d <= 0 ? "Current" : d <= 30 ? "1–30" : d <= 60 ? "31–60" : d <= 90 ? "61–90" : "90+");

/* ------------------------------------------------------------------ building loans */
export function emiSched(P: number, rate: number, n: number, date: string) {
  const tot = money(((P * rate) / 1200) * n);
  const rows: EmiRow[] = [];
  let pr = P;
  let ir = tot;
  for (let k = 1; k <= n; k++) {
    const p = k === n ? pr : money(P / n);
    const i = k === n ? ir : money(tot / n);
    rows.push({ n: k, due: addPeriod(date, "Monthly", k), p, i, paidP: 0, paidI: 0 });
    pr -= p;
    ir -= i;
  }
  return { tot, rows, amt: money((P + tot) / n) };
}

export interface ItemInput {
  type: string;
  purity: string;
  gross: unknown;
  stone: unknown;
  pieces: unknown;
  hallmark?: string;
  desc?: string;
  photo?: string;
  rate?: number;
}
export interface LoanInput {
  /** Predefined product the loan is written under (its terms are enforced). */
  productId?: string;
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
  items: ItemInput[];
  emiN?: number;
  mode: string;
  accountId: string;
  ref?: string;
  witness?: string;
  remarks?: string;
  packet?: string;
  seeded?: boolean;
}

export function toItem(db: DB, i: ItemInput, pledgeRate: number): GoldItem {
  const gross = num(i.gross);
  const stone = num(i.stone);
  return {
    type: i.type, purity: i.purity, gross, stone, net: Math.max(0, gross - stone), pieces: Math.max(1, Math.round(num(i.pieces) || 1)),
    hallmark: i.hallmark ?? "", desc: i.desc ?? "", photo: i.photo ?? "",
    rate: i.rate || (pledgeRate * purRate(db, i.purity)) / (purRate(db, "22") || 1),
  };
}

/** Creates the loan record only (no ledger effect). */
export function buildLoan(d: DB, o: LoanInput): GoldLoan {
  const g = gold(d);
  const l: GoldLoan = {
    id: uid(), no: `GL-${o.date.slice(0, 4)}-${goldSeq(d, "loan", 5)}`, memberId: o.memberId, branchId: o.branchId, date: o.date, due: o.due,
    amount: money(o.amount), rate: num(o.rate), schemeId: o.schemeId || "", ltv: num(o.ltv), goldValue: money(o.goldValue), pledgeRate: num(o.pledgeRate),
    penaltyRate: num(o.penaltyRate), pf: money(o.pf), staffId: o.staffId || "", items: o.items.map((i) => toItem(d, i, num(o.pledgeRate))),
    emi: null, mode: o.mode || "Cash", accountId: o.accountId || "", ref: o.ref || "", witness: o.witness || "", remarks: o.remarks || "", status: "Active",
    ev: [{ d: o.date, a: money(o.amount) }], topups: [], packet: o.packet || "", batchId: "", createdBy: d.user.name, seeded: !!o.seeded,
  };
  if (o.emiN) {
    const e = emiSched(l.amount, l.rate, o.emiN, o.date);
    l.emi = { n: o.emiN, amt: e.amt, tot: e.tot, sched: e.rows };
    l.due = e.rows[e.rows.length - 1].due;
  }
  g.loans.push(l);
  return l;
}

function seedGold(d: DB, g: GoldDB) {
  g.rates.push({ date: "2026-05-18", c24: 16000, c22: 14000, c20: 12000, c18: 0 });
  g.itemTypes = ITEM_TYPES_DEFAULT.map((n, i) => ({ id: uid(), name: n, sort: (i + 1) * 10 }));
  g.schemes.push({
    ...newScheme(), name: "Gold Loan 12%", desc: "Default — 12% p.a., 6mo, 75% LTV", slabOn: true, ltv: 90, minAmt: 5000, maxAmt: 1000000,
    minDays: 30, maxDays: 180, pf: 2,
  });
  g.banks.push({ id: uid(), name: "SBI", branch: "Hosur", accNo: "1245879654", holder: "Balaji", ifsc: "SBIN000673", rate: 1, pf: 2, appr: 0, contact: "", phone: "", active: true });
  const m = (n: string) => d.members.find((x) => x.name.toLowerCase().startsWith(n));
  const m1 = m("maria");
  const m3 = m("viji") ?? m("anjali");
  const sc = g.schemes[0].id;
  const b1 = d.branches[0].id;
  const st = d.staff[0]?.id ?? "";
  const mk = (mm: typeof m1, date: string, due: string, amt: number, rate: number, ltv: number, rpg: number, item: string, w: number) =>
    mm ? buildLoan(d, {
      memberId: mm.id, branchId: b1, date, due, amount: amt, rate, schemeId: sc, ltv, goldValue: w * rpg, pledgeRate: rpg, penaltyRate: 24, pf: money(amt * 0.02),
      staffId: st, mode: "Cash", accountId: "", items: [{ type: item, purity: "22", gross: w, stone: 0, pieces: 1 }], seeded: true,
    }) : undefined;
  mk(m1, "2026-05-08", "2026-06-07", 90000, 12, 90, 12000, "Necklace / Chain", 10);
  mk(m1, "2026-05-18", "2026-10-17", 100000, 12, 90, 14000, "Ring", 10);
  const l3 = mk(m3, "2026-06-03", "2027-06-02", 20000, 30, 90, 14000, "Ring", 2);
  if (l3) {
    l3.rate = 30;
    const pid = uid();
    l3.ev.push({ d: "2026-06-10", a: -1000, pid });
    g.payments.push({
      id: pid, no: receiptNo(d), date: "2026-06-10", loanId: l3.id, memberId: l3.memberId, type: "PartPayment", mode: "Cash", accountId: "", ref: "",
      principal: 1000, interest: 0, penalty: 0, fcl: 0, total: 1000, by: d.user.name, seeded: true,
    });
  }
}

/* ------------------------------------------------------------------ disbursement */
export interface LoanQuote {
  items: GoldItem[];
  val: number;
  elig: number;
  amt: number;
  ltv: number;
  L: number;
  months: number;
  mi: number;
  ti: number;
  pf: number;
  net: number;
  tot: number;
}

/** Live numbers for the new-loan form. */
export function quoteLoan(db: DB, f: { items: ItemInput[]; pledgeRate: unknown; amount: unknown; rate: unknown; ltv: unknown; pf: unknown; date: string; due: string; emiN?: number }): LoanQuote {
  const items = f.items.map((i) => toItem(db, i, num(f.pledgeRate)));
  const val = valueOfItems(db, items, rateRow(db), f.pledgeRate);
  const amt = num(f.amount);
  const rate = num(f.rate);
  const ltv = num(f.ltv);
  const emiN = Math.max(0, Math.round(f.emiN ?? 0));
  const months = emiN ? emiN : f.date && f.due && f.due > f.date ? monthsBetween(f.date, f.due) : 0;
  const pf = num(f.pf);
  const ti = money(((amt * rate) / 1200) * months);
  return { items, val, elig: money((val * ltv) / 100), amt, ltv, L: val && amt ? (amt / val) * 100 : 0, months, mi: money((amt * rate) / 1200), ti, pf, net: amt - pf, tot: amt + ti };
}

/** Soft warnings that need an explicit confirmation before disbursing. */
export function loanWarnings(db: DB, o: { amount: number; goldValue: number; days: number; schemeId: string }): string[] {
  const sc = schemeById(db, o.schemeId);
  const out: string[] = [];
  if (sc && (o.days < num(sc.minDays) || o.days > num(sc.maxDays))) out.push(`Loan period ${o.days} days is outside the scheme range (${sc.minDays}–${sc.maxDays} days).`);
  const L = ratio(o.amount, o.goldValue);
  if (L > gold(db).settings.maxLtv) out.push(`LTV is ${L.toFixed(1)}% which exceeds the ${gold(db).settings.maxLtv}% guideline.`);
  return out;
}

export type DisburseInput = Omit<LoanInput, "goldValue">;
/** Validates, creates the loan and posts the disbursement (and processing fee) to the ledger. Throws a readable Error. */
export function disburseLoan(d: DB, o: DisburseInput): GoldLoan {
  requirePerm(d, "gold.disburse");
  const m = memberOf(d, o.memberId);
  if (!m) throw new Error("Select a member (type name / mobile and pick from the list)");
  o.items.forEach((it, i) => {
    if (!(num(it.gross) > 0)) throw new Error(`Gross weight is required for item ${i + 1}`);
    if (num(it.stone) < 0 || num(it.stone) >= num(it.gross)) throw new Error(`Item ${i + 1}: stone weight must be less than gross weight`);
    if (!(num(it.pieces) >= 1)) throw new Error(`Item ${i + 1}: pieces must be at least 1`);
  });
  if (!(num(o.pledgeRate) > 0)) throw new Error("Gold rate at pledge is required — update today's gold rate first");
  if (!o.date) throw new Error("Loan date is required");
  if (o.date > d.businessDate) throw new Error("Loan date cannot be in the future");
  if (!o.due || o.due <= o.date) throw new Error("Due date must be after the loan date");
  const amt = money(o.amount);
  if (!(amt > 0)) throw new Error("Enter the loan amount");
  const val = valueOfItems(d, o.items.map((i) => toItem(d, i, num(o.pledgeRate))), rateRow(d), o.pledgeRate);
  const elig = money((val * num(o.ltv)) / 100);
  if (amt > elig) throw new Error(`Loan amount ${inr(amt)} exceeds the eligible amount ${inr(elig)} (${o.ltv}% LTV of gold value ${inr(val)})`);
  if (num(o.rate) < 0 || num(o.penaltyRate) < 0) throw new Error("Rates cannot be negative");
  if (o.pf < 0 || o.pf >= amt) throw new Error("Processing fee must be between 0 and the loan amount");
  const sc = schemeById(d, o.schemeId);
  if (sc) {
    if (amt < num(sc.minAmt) || (num(sc.maxAmt) && amt > num(sc.maxAmt))) throw new Error(`Loan amount must be between ${inr(sc.minAmt)} and ${inr(sc.maxAmt)} for scheme "${sc.name}"`);
    if (o.emiN && !sc.allowEmi) throw new Error(`Scheme "${sc.name}" does not allow EMI-based repayment (enable "Allow EMI" on the scheme)`);
  }
  if (o.emiN !== undefined && !(o.emiN >= 0)) throw new Error("Enter the number of EMIs");
  if (o.productId) {
    const p = productById(d, o.productId);
    if (!p || !p.active) throw new Error("This loan product is not available");
    const ps = schemeById(d, p.schemeId);
    if (!ps || o.schemeId !== p.schemeId) throw new Error(`Product "${p.name}" must use its own scheme`);
    if (num(o.rate) !== num(ps.rate) || num(o.ltv) !== num(ps.ltv) || num(o.penaltyRate) !== num(ps.penalty)) throw new Error(`Product "${p.name}" has fixed rate, LTV and penalty: they cannot be changed`);
    const days = Math.round((Date.parse(o.due) - Date.parse(o.date)) / 86400000);
    if (!o.emiN && days !== num(p.tenureDays)) throw new Error(`Product "${p.name}" runs for ${p.tenureDays} days`);
    const net = o.items.map((i) => toItem(d, i, num(o.pledgeRate))).reduce((a, i) => a + num(i.net), 0);
    if (num(p.amountPerGram) > 0 && amt > money(num(p.amountPerGram) * net)) throw new Error(`Product "${p.name}" allows at most ${inr(num(p.amountPerGram))} per gram: ${inr(money(num(p.amountPerGram) * net))} for ${net.toFixed(3)} g`);
    if (num(p.maxAmount) > 0 && amt > num(p.maxAmount)) throw new Error(`Product "${p.name}" allows at most ${inr(p.maxAmount)} per loan`);
  }
  const ac = accountOf(d, o.accountId);
  if (!ac) throw new Error("Cash / Bank Account is required");
  if (acctBal(d, ac.id) < amt) throw new Error(`Insufficient balance in ${ac.name}: ${inr2(acctBal(d, ac.id))} available, ${inr(amt)} needed`);
  const l = buildLoan(d, { ...o, amount: amt, goldValue: val, accountId: ac.id });
  if (o.productId) l.productId = o.productId;
  addTxn(d, { date: l.date, accountId: ac.id, dir: "out", amount: l.amount, type: "Gold Loan Disbursement", ref: l.no, narration: `${l.no} ${m.name}`, glId: l.id });
  if (l.pf > 0) addTxn(d, { date: l.date, accountId: ac.id, dir: "in", amount: l.pf, type: "Gold Loan Processing Fee", ref: l.no, narration: `Processing fee ${l.no}`, glId: l.id });
  return l;
}

/* ------------------------------------------------------------------ payments */
export function emiAlloc(l: GoldLoan, amount: number) {
  let left = amount;
  const al: EmiAlloc[] = [];
  for (const r of l.emi?.sched ?? []) {
    if (left <= 0) break;
    const oi = r.i - r.paidI;
    const op = r.p - r.paidP;
    if (oi + op <= 0) continue;
    const ci = Math.min(left, oi);
    left -= ci;
    const cp = Math.min(left, op);
    left -= cp;
    al.push({ n: r.n, p: cp, i: ci });
  }
  return { al, p: al.reduce((a, x) => a + x.p, 0), i: al.reduce((a, x) => a + x.i, 0), left };
}

export interface ApplyPay {
  date: string;
  type: GoldPayType;
  mode: string;
  accountId: string;
  ref?: string;
  principal: number;
  interest: number;
  penalty: number;
  fcl?: number;
  remarks?: string;
  alloc?: EmiAlloc[];
  close?: boolean;
  fclId?: string;
}
/** Posts a receipt: principal events, EMI allocation, cash entry and (optionally) closes the loan. */
export function applyPay(d: DB, l: GoldLoan, o: ApplyPay): GoldPayment {
  const P = money(o.principal);
  const I = money(o.interest);
  const pen = money(o.penalty);
  const fc = money(o.fcl ?? 0);
  const tot = P + I + pen + fc;
  if (tot <= 0) throw new Error("Enter an amount greater than zero");
  const ac = accountOf(d, o.accountId);
  if (!ac) throw new Error("Cash / Bank Account is required");
  const pay: GoldPayment = {
    id: uid(), no: receiptNo(d), date: o.date, loanId: l.id, memberId: l.memberId, type: o.type, mode: o.mode, accountId: o.accountId, ref: o.ref || "",
    principal: P, interest: I, penalty: pen, fcl: fc, total: tot, remarks: o.remarks || "", by: d.user.name, fclId: o.fclId || "",
  };
  if (P) l.ev.push({ d: o.date, a: -P, pid: pay.id });
  const emi = l.emi;
  if (emi) {
    let al = o.alloc;
    if (o.close) {
      al = [];
      for (const r of emi.sched) {
        const rp = r.p - r.paidP;
        const ri = r.i - r.paidI;
        if (rp + ri > 0) al.push({ n: r.n, p: rp, i: ri });
      }
    }
    if (al) {
      pay.alloc = al;
      for (const a of al) {
        const r = emi.sched.find((x) => x.n === a.n);
        if (r) {
          r.paidP += a.p;
          r.paidI += a.i;
        }
      }
    }
  }
  gold(d).payments.push(pay);
  addTxn(d, { date: o.date, accountId: o.accountId, dir: "in", amount: tot, type: PAY_TXN[o.type] || "Gold Receipts", ref: pay.no, narration: `${l.no} ${memberOf(d, l.memberId)?.name ?? ""}`, glId: l.id });
  if (o.close) {
    l.status = "Closed";
    l.closedOn = o.date;
    l.closedBy = pay.id;
  }
  return pay;
}

/** Reverses a receipt: restores the loan, debits the account. Throws if not reversible. */
export function reversePay(d: DB, p: GoldPayment) {
  const l = loanById(d, p.loanId);
  if (!l) throw new Error("Loan not found");
  if (p.reversed) throw new Error("Already reversed");
  if (p.type === "Foreclosure" || p.type === "Auction") throw new Error("Foreclosure / auction receipts cannot be reversed here (needs Admin revert)");
  if (acctBal(d, p.accountId) < p.total) throw new Error(`Insufficient balance in ${accountOf(d, p.accountId)?.name} to reverse this receipt`);
  l.ev = l.ev.filter((e) => e.pid !== p.id);
  const emi = l.emi;
  if (emi && p.alloc) {
    for (const a of p.alloc) {
      const r = emi.sched.find((x) => x.n === a.n);
      if (r) {
        r.paidP -= a.p;
        r.paidI -= a.i;
      }
    }
  }
  if (l.status === "Closed" && l.closedBy === p.id) {
    l.status = "Active";
    l.closedOn = "";
    l.closedBy = "";
  }
  p.reversed = true;
  p.reversedOn = d.businessDate;
  addTxn(d, { accountId: p.accountId, dir: "out", amount: p.total, type: "Gold Payment Reversal", ref: p.no, narration: `Reversal of ${p.no} ${l.no}`, glId: l.id });
}

export interface PayForm {
  date: string;
  type: GoldPayType;
  mode: string;
  accountId: string;
  ref: string;
  principal: number;
  interest: number;
  penalty: number;
  fcl: number;
  emiAmount: number;
  remarks: string;
}
/** Validates a collection form against the dues on that date; returns what applyPay needs. Throws a readable Error. */
export function planPayment(db: DB, l: GoldLoan, f: PayForm): ApplyPay {
  if (l.status !== "Active") throw new Error(`Loan ${l.no} is ${l.status} — no payment can be collected`);
  const t = f.type;
  const last = lastTxDate(db, l);
  if (!f.date || !isIso(f.date)) throw new Error("Payment date is required");
  if (f.date > db.businessDate) throw new Error("Payment date cannot be in the future");
  if (f.date < last) throw new Error(`Payment date cannot be earlier than the last transaction on this loan (${last})`);
  if (!f.accountId) throw new Error("Cash / Bank Account is required");
  const d = dues(db, l, f.date);
  const { principal: P, interest: I, penalty: pen } = f;
  const fc = t === "FullRedemption" ? f.fcl : 0;
  if ([P, I, pen, fc].some((x) => x < 0)) throw new Error("Amounts cannot be negative");
  if (P + I + pen + fc <= 0) throw new Error("Enter an amount greater than zero");
  if (t !== "EMI" && I > d.I) throw new Error(`Interest paid ${inr(I)} exceeds interest due ${inr(d.I)}`);
  if (pen > d.pen) throw new Error(`Penalty paid ${inr(pen)} exceeds penalty due ${inr(d.pen)}`);
  if (fc > d.fcl) throw new Error(`Pre-closure charge cannot exceed ${inr(d.fcl)}`);
  let alloc: EmiAlloc[] | undefined;
  let close = false;
  if (t === "InterestOnly") {
    if (P > 0) throw new Error("Interest Only payment cannot include principal — choose Part Payment");
  } else if (t === "PartPayment") {
    if (!(P > 0)) throw new Error("Enter the principal amount being paid");
    if (P >= d.P) throw new Error("Principal paid equals / exceeds the outstanding — use Full Redemption to close the loan");
  } else if (t === "FullRedemption") {
    if (P !== d.P) throw new Error(`Full redemption requires principal paid = outstanding ${inr(d.P)}`);
    close = true;
  } else if (t === "EMI") {
    if (!l.emi) throw new Error("This loan is not EMI based");
    if (!(f.emiAmount > 0)) throw new Error("Enter the EMI amount received");
    const a = emiAlloc(l, f.emiAmount);
    if (a.left > 0) throw new Error("EMI amount exceeds the remaining instalment balance");
    alloc = a.al;
    const remain = l.emi.sched.reduce((s, r) => s + (r.p - r.paidP) + (r.i - r.paidI), 0) - (a.p + a.i);
    close = remain <= 0 && pen === d.pen;
  }
  return { date: f.date, type: t, mode: f.mode, accountId: f.accountId, ref: f.ref, principal: P, interest: I, penalty: pen, fcl: fc, remarks: f.remarks, alloc, close };
}
export const collectPayment = (d: DB, l: GoldLoan, f: PayForm): GoldPayment => applyPay(d, l, planPayment(d, l, f));

/** Suggested EMI amount for a payment date. */
export function emiNeed(l: GoldLoan, date: string) {
  const un = (l.emi?.sched ?? []).filter((r) => r.p - r.paidP + r.i - r.paidI > 0);
  const cur = un.filter((r) => r.due <= date);
  return (cur.length ? cur : un.slice(0, 1)).reduce((a, r) => a + r.p - r.paidP + r.i - r.paidI, 0);
}

/* ------------------------------------------------------------------ top-up, renewal, release, auction */
export function maxTopup(db: DB, l: GoldLoan) {
  const ltv = num(l.ltv) || num(schemeOf(db, l)?.ltv) || 75;
  const d0 = dues(db, l);
  const val = valueNow(db, l);
  return { ltv, val, max: Math.max(0, money((val * ltv) / 100) - d0.P - d0.I), d0 };
}
export interface TopupInput { amount: number; date: string; due: string; accountId: string; remarks: string }
export function topupLoan(d: DB, l: GoldLoan, f: TopupInput) {
  if (l.status !== "Active") throw new Error("Only active loans can be topped up");
  if (l.emi) throw new Error("EMI-based loans cannot be topped up — close and re-issue the loan");
  const a = money(f.amount);
  const { max } = maxTopup(d, l);
  if (!(a > 0)) throw new Error("Enter the top-up amount");
  if (a > max) throw new Error(`Top-up ${inr(a)} exceeds the maximum available ${inr(max)}`);
  if (!f.date || f.date > d.businessDate) throw new Error("Invalid top-up date");
  const last = lastTxDate(d, l);
  if (f.date < last) throw new Error(`Date cannot be earlier than the last transaction (${last})`);
  if (!f.due || f.due <= f.date) throw new Error("Due date must be after the top-up date");
  const ac = accountOf(d, f.accountId);
  if (!ac) throw new Error("Cash / Bank Account is required");
  if (acctBal(d, ac.id) < a) throw new Error(`Insufficient balance in ${ac.name}: ${inr2(acctBal(d, ac.id))}`);
  l.ev.push({ d: f.date, a, tu: true });
  l.topups.push({ date: f.date, amount: a, due: f.due, remarks: f.remarks, accountId: ac.id });
  l.due = f.due;
  addTxn(d, { date: f.date, accountId: ac.id, dir: "out", amount: a, type: "Gold Loan Top-Up", ref: l.no, narration: `Top-up ${l.no} ${memberOf(d, l.memberId)?.name ?? ""}`, glId: l.id });
}

export function renewLoan(d: DB, l: GoldLoan, f: { newDue: string; mode: string; accountId: string }) {
  if (l.emi) throw new Error("EMI loans cannot be renewed — collect the remaining EMIs or foreclose");
  const du = dues(d, l);
  const due0 = du.I + du.pen;
  if (!f.newDue || f.newDue <= d.businessDate) throw new Error("New due date must be after today");
  if (f.newDue <= l.due) throw new Error("New due date must be later than the current due date");
  if (due0 > 0 && !f.accountId) throw new Error("Cash / Bank Account is required");
  if (due0 > 0) applyPay(d, l, { date: d.businessDate, type: "InterestOnly", mode: f.mode, accountId: f.accountId, principal: 0, interest: du.I, penalty: du.pen, remarks: "Renewal" });
  (l.renewals ??= []).push({ date: d.businessDate, oldDue: l.due, newDue: f.newDue, paid: due0 });
  l.due = f.newDue;
}

/** Remaining-gold maths for a part release. */
export function releaseCalc(db: DB, l: GoldLoan, released: number[]) {
  const d = dues(db, l);
  const ltv = num(l.ltv) || num(schemeOf(db, l)?.ltv) || 75;
  const keep = l.items.filter((_, i) => !released.includes(i));
  const rv = money(keep.reduce((a, i) => a + i.net * purRate(db, i.purity), 0));
  const allowed = money((rv * ltv) / 100);
  return { d, ltv, keep, rv, allowed, minPay: Math.max(0, d.P - allowed) };
}
export function releaseItems(d: DB, l: GoldLoan, f: { released: number[]; principal: number; interest: number; mode: string; accountId: string }) {
  if (l.emi) throw new Error("Part release is not available for EMI loans");
  if (l.items.length < 2) throw new Error("Part release needs at least 2 pledged items — use Full Redemption to release everything");
  if (activeBatchOf(d, l)) throw new Error(`The gold of ${l.no} is repledged with the bank — close the batch first`);
  const c = releaseCalc(d, l, f.released);
  const Pp = money(f.principal);
  const I = money(f.interest);
  if (!f.released.length) throw new Error("Select at least one item to release");
  if (!c.keep.length) throw new Error("At least one item must remain pledged");
  if (Pp < 0 || I < 0) throw new Error("Amounts cannot be negative");
  if (Pp >= c.d.P) throw new Error("Principal paid must be less than the outstanding — use Full Redemption to close");
  if (I > c.d.I) throw new Error(`Interest paid exceeds interest due ${inr(c.d.I)}`);
  if (c.d.P - Pp > c.allowed) throw new Error(`Outstanding after payment ${inr(c.d.P - Pp)} exceeds ${inr(c.allowed)} allowed on the remaining gold — pay at least ${inr(c.minPay)} principal`);
  if (Pp + I > 0 && !f.accountId) throw new Error("Cash / Bank Account is required");
  if (Pp + I > 0) applyPay(d, l, { date: d.businessDate, type: "PartPayment", mode: f.mode, accountId: f.accountId, principal: Pp, interest: I, penalty: 0, remarks: "Part release" });
  const rel = f.released.map((i) => l.items[i]);
  (l.releases ??= []).push({ date: d.businessDate, items: rel });
  l.items = c.keep;
  l.goldValue = money(l.items.reduce((a, i) => a + i.net * num(i.rate), 0));
  return rel;
}

export function addLoanItem(d: DB, l: GoldLoan, f: { type: string; purity: string; gross: number; stone: number; pieces: number; desc: string }) {
  if (!(f.gross > 0)) throw new Error("Gross weight is required");
  if (f.stone < 0 || f.stone >= f.gross) throw new Error("Stone weight must be less than gross weight");
  const rate = purRate(d, f.purity);
  const it: GoldItem = { type: f.type, purity: f.purity, gross: f.gross, stone: f.stone, net: f.gross - f.stone, pieces: Math.max(1, Math.round(f.pieces)), hallmark: "", desc: f.desc, photo: "", rate };
  l.items.push(it);
  l.goldValue = money(l.goldValue + it.net * rate);
}

export interface AuctionInput { date: string; buyer: string; sale: number; mode: string; accountId: string; refund: boolean }
export function auctionLoan(d: DB, l: GoldLoan, f: AuctionInput): GoldAuction {
  const bt = activeBatchOf(d, l);
  if (bt) throw new Error(`Gold of ${l.no} is repledged with the bank (batch ${bt.no}) — close the batch first`);
  if (l.status !== "Active") throw new Error("Only active loans can be auctioned");
  const s = money(f.sale);
  const dd = dues(d, l, f.date || d.businessDate);
  if (!f.buyer.trim()) throw new Error("Buyer name is required");
  if (!(s > 0)) throw new Error("Enter the sale amount");
  if (!f.accountId) throw new Error("Cash / Bank Account is required");
  if (f.date > d.businessDate || f.date < lastTxDate(d, l)) throw new Error("Auction date must be between the last transaction and today");
  const surplus = Math.max(0, s - dd.total);
  const refund = f.refund ? surplus : 0;
  if (refund && acctBal(d, f.accountId) + s < refund) throw new Error("Insufficient balance for refund");
  const rec = Math.min(s, dd.total);
  const pen = Math.min(rec, dd.pen);
  const int = Math.min(rec - pen, dd.I);
  const prin = rec - pen - int;
  const short = dd.P - prin;
  const pay: GoldPayment = { id: uid(), no: receiptNo(d), date: f.date, loanId: l.id, memberId: l.memberId, type: "Auction", mode: f.mode, accountId: f.accountId, ref: "", principal: prin, interest: int, penalty: pen, fcl: 0, total: rec, by: d.user.name };
  if (prin) l.ev.push({ d: f.date, a: -prin, pid: pay.id });
  if (short > 0) l.ev.push({ d: f.date, a: -short, pid: pay.id, wo: true });
  const g = gold(d);
  g.payments.push(pay);
  l.status = "Auctioned";
  l.closedOn = f.date;
  l.closedBy = pay.id;
  const au: GoldAuction = {
    id: uid(), no: goldSeq(d, "auction", 4, `AUC-${yr(d)}-`), loanId: l.id, date: f.date, buyer: f.buyer.trim(), sale: s, dues: dd.total, principal: dd.P, interest: dd.I, penalty: dd.pen,
    recovered: rec, surplus, refund, shortfall: Math.max(0, dd.total - s), lossP: Math.max(0, short), accountId: f.accountId, weight: itemsWeight(l.items), cost: money(l.amount),
  };
  g.auctions.push(au);
  addTxn(d, { date: f.date, accountId: f.accountId, dir: "in", amount: s, type: "Gold Auction Receipts", ref: au.no, narration: `Auction ${l.no} to ${au.buyer}`, glId: l.id });
  if (refund) addTxn(d, { date: f.date, accountId: f.accountId, dir: "out", amount: refund, type: "Gold Auction Surplus Refund", ref: au.no, narration: `Surplus refund ${l.no}`, glId: l.id });
  return au;
}

/* ------------------------------------------------------------------ ledger */
export interface LedgerRow {
  d: string;
  t: string;
  ref: string;
  dr: number;
  cr: number;
  pa?: number;
  pi?: number;
  pp?: number;
  bal: number;
}
export function loanRows(db: DB, l: GoldLoan): LedgerRow[] {
  const rows: LedgerRow[] = [{ d: l.date, t: "Disbursement", ref: l.no, dr: l.amount, cr: 0, bal: l.amount }];
  const items: Omit<LedgerRow, "bal">[] = [];
  l.topups.forEach((t) => items.push({ d: t.date, t: "Top-Up", ref: l.no, dr: t.amount, cr: 0, pa: t.amount }));
  payList(db, l).forEach((p) => items.push({ d: p.date, t: PAY_LABEL[p.type] ?? p.type, ref: p.no, dr: 0, cr: p.total, pa: -p.principal, pi: p.interest, pp: p.penalty }));
  items.sort((a, b) => a.d.localeCompare(b.d));
  let bal = l.amount;
  items.forEach((i) => {
    bal += i.pa || 0;
    rows.push({ ...i, bal });
  });
  return rows;
}

/* ------------------------------------------------------------------ notices */
export const NOTICE_TYPES = ["1st Reminder", "2nd Notice", "Final Notice (Auction)"];
/** Notice level suggested by the days overdue. */
export const suggestedNotice = (odDays: number) => NOTICE_TYPES[odDays > 60 ? 2 : odDays > 30 ? 1 : 0];
export function issueNotice(d: DB, l: GoldLoan, f: { type: string; date: string }): GoldNotice {
  const date = f.date || d.businessDate;
  if (date > d.businessDate) throw new Error("Notice date cannot be in the future");
  const du = dues(d, l);
  const n: GoldNotice = { id: uid(), no: goldSeq(d, "notice", 4, `NTC-${yr(d)}-`), loanId: l.id, date, type: f.type, amount: du.total, odDays: du.odDays };
  gold(d).notices.push(n);
  return n;
}
