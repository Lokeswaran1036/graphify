/* eslint-disable @typescript-eslint/no-explicit-any -- feature modules keep their own typed collections on the shared DB; the core stays loosely typed on purpose */
import type { DB, Group, Loan, Member } from "./types";
import { allocate, calcLoan, nextSeq } from "./engine";
import { uid } from "./utils";

/** The demo data set shown on first launch (and after "Reset demo data"). */
export function createSeed(): DB {
  const db: DB = {
    businessDate: "2026-06-18",
    seq: {},
    user: { name: "Balaji", role: "Admin", email: "balaji@infinexcorp.io" },
    company: {
      code: "005", name: "Infinex", tagline: "", address: "123 Main Street", city: "", state: "", phone: "9345549232",
      email: "balaji@infinexcorp.io", gstin: "", pan: "", license: "", active: true, created: "2026-05-06",
      features: { credit: true, equifax: true, crif: false, aadhaar: true, pan: true, bank: false, mobile: false, lpg: false },
    },
    branches: [
      { id: "b1", code: "HO001", name: "Hosur", type: "HO", city: "", manager: "", phone: "", email: "", address: "", active: true },
      { id: "b2", code: "K256", name: "IB-KARATTUPALAYAM", type: "Branch", city: "", manager: "ARUN", phone: "9898989898", email: "", address: "", active: true },
      { id: "b3", code: "SYC001", name: "SHRI YUVI CAPITAL FINANCE", type: "HO", city: "COIMBATORE", manager: "VIGNESH", phone: "9159077888", email: "", address: "", active: true },
    ],
    staff: [
      { id: "s1", name: "Balaji", designation: "Branch Manager", role: "Admin", branchId: "b1", ctc: 25000, active: true },
      { id: "s2", name: "Munees", designation: "Field Officer", role: "Field Agent", branchId: "b1", ctc: 18000, active: true },
    ],
    designations: ["Branch Manager", "Field Officer", "Accountant", "Collection Agent", "Area Manager"],
    roles: [["Admin", "Full access"], ["Branch Manager", "Branch operations"], ["Field Agent", "Collections & members"], ["Accountant", "Finance & vouchers"]],
    accounts: [
      { id: "a1", name: "Hosur-Branch-Cash Drawer", kind: "Cash", branchId: "b1", accNo: "", opening: 174814, active: true },
      { id: "a2", name: "CSB-Hosur", kind: "Bank", branchId: "b1", accNo: "8098641075", opening: 300000, active: true },
      { id: "a3", name: "SBI-Hosur-Balaji", kind: "Bank", branchId: "b1", accNo: "20441672", opening: 990510, active: true, isDefault: true },
    ],
    heads: [
      ["4001", "Processing Fee Income", "Income"], ["4002", "Interest Income", "Income"], ["4003", "Other Income", "Income"], ["4004", "Penal Charges", "Income"],
      ["5001", "Salaries", "Expense"], ["5002", "Rent", "Expense"], ["5003", "Office Expenses", "Expense"], ["5004", "Travel & Conveyance", "Expense"], ["5005", "Bank Charges", "Expense"],
      ["3001", "Owner Capital", "Capital"],
    ],
    members: [], groups: [], loans: [], payments: [], txns: [], vouchers: [], attendance: {}, weeklyOff: [0],
    products: [
      { id: "p1", name: "10K10W", amount: 10000, rate: 52, freq: "Weekly", tenure: 20, pf: 2.5, ins: 5, gst: 0, method: "Flat", model: "Standard" },
      { id: "p2", name: "20K25W", amount: 20000, rate: 52, freq: "Weekly", tenure: 25, pf: 2.5, ins: 5, gst: 0, method: "Flat", model: "Cut" },
      { id: "p3", name: "Monthly-30K", amount: 30000, rate: 24, freq: "Monthly", tenure: 12, pf: 2, ins: 2, gst: 18, method: "Reducing", model: "Standard" },
      ...CATEGORY_PRODUCTS,
    ],
    schemes: [
      { id: "sc1", name: "10K10W", product: "p1", note: "Standard weekly scheme" },
      { id: "sc2", name: "20K25W", product: "p2", note: "Interest collected upfront" },
    ],
    incentive: {
      branchId: "", effective: "2026-06-18", minDisb: 0, disb: 0.5, coll: 0.3, int: 2, penalty: 0,
      slabs: [
        { min: 0, max: 2000000, disb: 0.25, coll: 0, int: 0 },
        { min: 2000000, max: 4000000, disb: 0.3, coll: 0, int: 0 },
        { min: 4000000, max: 5000000, disb: 0.35, coll: 0, int: 0 },
        { min: 5000000, max: "", disb: 0.4, coll: 0, int: 0 },
      ],
    },
    policy: { cgt: true, loanVoid: true, sundayRule: "Off", insurance: "Liability", gstFees: "Liability" },
    goals: { disbursement: 500000, collection: 22583, newCustomers: 60, npa: 5, margin: 30 },
    budget: { expectedIncome: 0, expenses: {} },
  };

  const mem = (code: string, name: string, mobile: string, aadhaar: string, kyc: string, city: string): Member => ({
    id: uid(), code, name, mobile, aadhaar, pan: "", dob: "", gender: "", address: "", city, occupation: "", branchId: "b1", kyc, active: true, groupId: "", createdAt: "2026-05-06",
  });
  const m1 = mem("M20260001", "Balaji", "8096641075", "****9123", "Verified", "Hosur");
  const m2 = mem("MFI1100001", "Alvin Rubina Mary", "08792273612", "****7998", "Pending", "Krishnagiri District");
  const m3 = mem("MFI1100002", "anjali", "968888888", "", "Pending", "");
  const m4 = mem("MFI1100003", "viji", "968888887", "****2121", "Pending", "Hosur");
  const m5 = mem("MFI1100004", "vii", "968888881", "", "Pending", "");
  db.members.push(m1, m2, m3, m4, m5);

  const g1: Group = {
    id: uid(), code: "SHG-H0001-001", name: "HOSUR STREE", type: "JLG", branchId: "b1", agentId: "", formed: "2026-05-08",
    meetingFreq: "Weekly", meetingDay: "Monday", meetingTime: "08:00", venue: "", headId: m1.id, memberIds: [m1.id], status: "Active", cgtDone: true,
  };
  db.groups.push(g1);
  m1.groupId = g1.id;

  const mk = (m: Member, prod: string, disb: string, firstEmi: string, agent: string, paidN: number, group?: string): Loan => {
    const p = db.products.find((x) => x.id === prod)!;
    const c = calcLoan(db, { ...p, disbDate: disb, firstEmi });
    const l: Loan = {
      id: uid(), no: "MFL-2026-" + nextSeq(db, "loan"), memberId: m.id, branchId: "b1", groupId: group || "", purpose: "Income Generation Loan (IGL)",
      agentId: agent, productId: prod, amount: p.amount, rate: p.rate, freq: p.freq, tenure: p.tenure, method: p.method, model: p.model,
      pfPct: p.pf, insPct: p.ins, gstPct: p.gst, loanDate: disb, disbDate: disb, firstEmi, netDisb: c.net, totalInterest: c.totalInt, emi: c.emi,
      pf: c.pf, ins: c.ins, schedule: c.schedule, status: "Active", mode: "Cash", accountId: "a1", type: group ? "Group" : "Individual",
    };
    db.loans.push(l);
    for (let i = 0; i < paidN; i++) {
      const s = l.schedule[i];
      allocate(db, l, s.total, null, s.due);
      db.payments.push({
        id: uid(), receipt: "MFR2605" + nextSeq(db, "receipt"), loanId: l.id, memberId: m.id, date: s.due, type: "EMI",
        principal: s.principal, interest: s.interest, penalty: 0, total: s.total, mode: "Cash", accountId: "a1", by: "Balaji",
      });
    }
    return l;
  };
  mk(m1, "p1", "2026-05-06", "2026-05-13", "s1", 2, g1.id);
  mk(m1, "p1", "2026-05-08", "2026-05-15", "s1", 0, g1.id);
  mk(m2, "p1", "2026-05-16", "2026-05-23", "s2", 1);
  mk(m4, "p1", "2026-05-18", "2026-05-25", "s1", 0);
  mk(m3, "p2", "2026-06-04", "2026-06-11", "s2", 1);
  const closed = mk(m1, "p1", "2026-05-11", "2026-05-18", "s1", 0, g1.id);
  closed.status = "Closed";
  closed.closedOn = "2026-05-11";
  closed.schedule.forEach((s) => { s.paidP = s.principal; s.paidI = s.interest; s.paidOn = "2026-05-11"; });
  db.payments.push({
    id: uid(), receipt: "MFR2605" + nextSeq(db, "receipt"), loanId: closed.id, memberId: m1.id, date: "2026-05-11", type: "FullClosure",
    principal: closed.amount, interest: closed.totalInterest, penalty: 0, total: closed.amount + closed.totalInterest, mode: "Cash", accountId: "a1", by: "Balaji",
  });
  return db;
}

/** Ready-made products for individual loans assessed on income. */
export const CATEGORY_PRODUCTS = [
  { id: "p-personal", name: "Personal-50K", category: "Personal", amount: 50000, rate: 18, freq: "Monthly", tenure: 18, pf: 2, ins: 1, gst: 18, method: "Reducing", model: "Standard" },
  { id: "p-business", name: "Business-1L", category: "Business", amount: 100000, rate: 16, freq: "Monthly", tenure: 24, pf: 1.5, ins: 1, gst: 18, method: "Reducing", model: "Standard" },
] as const;

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);

/** Repairs older, partial or hand-edited saved data so every screen can rely on the basic collections existing. */
export function normalizeDB(raw: unknown): DB {
  if (!isObj(raw) || !isObj(raw.company) || !/^\d{4}-\d{2}-\d{2}$/.test(String(raw.businessDate || ""))) return createSeed();
  const db = raw as any;
  let demo: any = null;
  const d = (k: string) => (demo ??= createSeed())[k];
  for (const k of ["branches", "staff", "accounts", "heads", "designations", "roles", "products", "schemes"]) {
    if (!Array.isArray(db[k]) || (["branches", "staff", "accounts"].includes(k) && !db[k].length)) db[k] = d(k);
  }
  if (!isObj(db.incentive)) db.incentive = d("incentive");
  // personal and business loan products arrived after the first release: add them to saved data once
  for (const p of CATEGORY_PRODUCTS) if (!db.products.some((x: { id: string }) => x.id === p.id)) db.products.push({ ...p });
  for (const k of ["members", "groups", "loans", "payments", "txns", "vouchers"]) if (!Array.isArray(db[k])) db[k] = [];
  if (!Array.isArray(db.weeklyOff)) db.weeklyOff = [0];
  for (const k of ["seq", "nav", "attendance", "goals", "budget", "user"]) if (!isObj(db[k])) db[k] = k === "user" ? { name: "Admin", role: "Admin" } : k === "goals" ? d("goals") : {};
  if (!isObj(db.policy)) db.policy = d("policy");
  if (!isObj(db.company.features)) db.company.features = {};
  if (!db.user.name) db.user.name = "Admin";
  if (!db.user.role) db.user.role = "Admin";
  if (typeof db.company.name !== "string" || !db.company.name.trim()) db.company.name = "Infinex";
  if (typeof db.budget.expectedIncome !== "number") db.budget.expectedIncome = 0;
  if (!isObj(db.budget.expenses)) db.budget.expenses = {};
  // Counters must never fall behind numbers already issued, or duplicate numbers would be handed out.
  const bump = (key: string, rows: any[], field: string, rx: RegExp) => {
    const max = rows.reduce((a, x) => { const m = rx.exec(String(x?.[field] ?? "")); return m ? Math.max(a, +m[1]) : a; }, 0);
    if ((db.seq[key] || 0) < max) db.seq[key] = max;
  };
  bump("loan", [...db.loans, ...(db.loanReqs || [])], "no", /-(\d+)$/);
  bump("receipt", db.payments, "receipt", /^MFR\d{4}(\d+)$/);
  bump("voucher", db.vouchers, "no", /^[RP]V(\d+)$/);
  return db as DB;
}
