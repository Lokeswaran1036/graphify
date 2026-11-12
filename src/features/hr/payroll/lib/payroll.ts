import { requirePerm } from "@/lib/permissions";
import type { DB, SalaryProfile, Staff } from "@/lib/types";
import { acctBal, accountOf, addTxn, nextSeq, staffName } from "@/lib/engine";
import { FieldError } from "@/lib/domain/form-errors";
import { inr, inr2, money, monthLabel, num, uid } from "@/lib/utils";
import { attKey, daysInMonth } from "./attendance";
import type { SalaryRecord } from "./types";

export const salaryOf = (db: DB) => (db.salary ?? []) as SalaryRecord[];
export const hrMonth = (db: DB) => db.businessDate.slice(0, 7);

/* ------------------------------------------------------------------ salary profile */
export interface ProfileInput {
  designation: string;
  ctc: string;
  basic: string;
  hra: string;
  conv: string;
  med: string;
  other: string;
  pfPct: string;
  tds: string;
  workDays: string;
  leavePaid: boolean;
  holidayPaid: boolean;
}
const PROFILE_NUMS = ["ctc", "basic", "hra", "conv", "med", "other", "pfPct", "tds", "workDays"] as const;

export const defaultProfile = (s: Staff): SalaryProfile =>
  s.sal ?? { designation: s.designation || "", ctc: s.ctc || 0, basic: 0, hra: 0, conv: 0, med: 0, other: 0, pfPct: 12, tds: 0, workDays: 26, leavePaid: true, holidayPaid: true };

export const profileGross = (p: Pick<SalaryProfile, "basic" | "hra" | "conv" | "med" | "other">) => p.basic + p.hra + p.conv + p.med + p.other;

export function saveProfile(db: DB, staffId: string, i: ProfileInput) {
  const s = db.staff.find((x) => x.id === staffId);
  if (!s) throw new Error("Staff member not found");
  const v = Object.fromEntries(PROFILE_NUMS.map((k) => [k, num(i[k])])) as Record<(typeof PROFILE_NUMS)[number], number>;
  const amounts = ["ctc", "basic", "hra", "conv", "med", "other", "tds"] as const;
  const bad = amounts.find((k) => v[k] < 0 || v[k] > 1e8);
  if (bad) throw new FieldError(bad, "Salary amounts must be between 0 and 10,00,00,000");
  const gross = profileGross(v);
  if (v.ctc <= 0) throw new FieldError("ctc", "Enter the monthly CTC");
  if (gross <= 0) throw new FieldError("basic", "Enter at least one earning component");
  if (gross > v.ctc) throw new FieldError("basic", `Gross ${inr(gross)} cannot exceed the monthly CTC ${inr(v.ctc)}`);
  if (v.pfPct < 0 || v.pfPct > 100) throw new FieldError("pfPct", "PF % must be between 0 and 100");
  if (v.workDays < 1 || v.workDays > 31) throw new FieldError("workDays", "Working days must be 1–31");
  if (v.tds > gross) throw new FieldError("tds", "TDS cannot exceed the gross salary");
  s.sal = { ...v, designation: i.designation, leavePaid: i.leavePaid, holidayPaid: i.holidayPaid };
  s.ctc = v.ctc;
  if (i.designation) s.designation = i.designation;
}

/* ------------------------------------------------------------------ prorated salary */
type Profiled = Staff & { sal: SalaryProfile };
export const hasProfile = (s: Staff): s is Profiled => !!s.sal;

/** Paid days from the month's attendance: Present 1, HalfDay 0.5, Leave / Holiday 1 when the profile counts them as paid. */
export function attDays(db: DB, s: Profiled, ms: string) {
  let marked = 0;
  let days = 0;
  const dim = daysInMonth(+ms.slice(0, 4), +ms.slice(5));
  for (let d = 1; d <= dim; d++) {
    const a = db.attendance[attKey(s.id, `${ms}-${String(d).padStart(2, "0")}`)];
    if (!a) continue;
    marked++;
    if (a.status === "Present") days++;
    else if (a.status === "HalfDay") days += 0.5;
    else if (a.status === "Leave" && s.sal.leavePaid) days++;
    else if (a.status === "Holiday" && s.sal.holidayPaid) days++;
  }
  return { marked, days };
}

/** Draft salary for a staff member: no attendance marked at all means the full month is paid. */
export function mkSalary(db: DB, s: Profiled, ms: string): SalaryRecord {
  const p = s.sal;
  const a = attDays(db, s, ms);
  const ratio = a.marked ? Math.min(1, a.days / p.workDays) : 1;
  const base = money(p.basic * ratio);
  const allow = money((p.hra + p.conv + p.med + p.other) * ratio);
  const gross = base + allow;
  const pf = money((base * p.pfPct) / 100);
  const tds = gross ? money(p.tds) : 0;
  return { id: uid(), staffId: s.id, month: ms, base, allow, gross, pf, tds, net: gross - pf - tds, days: a.marked ? a.days : p.workDays, noAtt: !a.marked, status: "Draft" };
}

export function bulkGenerate(db: DB, ms: string) {
  const missing: string[] = [];
  let n = 0;
  const list = (db.salary ??= []) as SalaryRecord[];
  for (const s of db.staff.filter((x) => x.active)) {
    if (!hasProfile(s)) { missing.push(s.name); continue; }
    if (list.some((r) => r.staffId === s.id && r.month === ms)) continue;
    list.push(mkSalary(db, s, ms));
    n++;
  }
  return { n, missing };
}

/* ------------------------------------------------------------------ manual records */
export interface SalaryInput {
  staffId: string;
  days: string;
  base: string;
  allow: string;
  pf: string;
  tds: string;
}

export function saveSalary(db: DB, i: SalaryInput, ms: string, editId?: string) {
  requirePerm(db, "payroll.run");
  const list = (db.salary ??= []) as SalaryRecord[];
  const r = editId ? list.find((x) => x.id === editId) : undefined;
  if (editId && !r) throw new Error("Salary record not found");
  if (r && r.status !== "Draft") throw new Error("Only draft salary records can be edited");
  const [b, a, pf, tds] = [i.base, i.allow, i.pf, i.tds].map(num);
  const days = num(i.days);
  if ([b, a, pf, tds].some((x) => x < 0)) throw new Error("Amounts cannot be negative");
  if ([b, a, pf, tds].some((x) => x > 1e8)) throw new Error("Amounts are too large");
  if (days < 0 || days > 31) throw new FieldError("days", "Paid days must be between 0 and 31");
  if (pf + tds > b + a) throw new Error("Deductions exceed gross");
  const staffId = r ? r.staffId : i.staffId;
  if (!staffId) throw new FieldError("staffId", "Select a staff member");
  if (!r && list.some((x) => x.staffId === staffId && x.month === ms)) throw new FieldError("staffId", "A record for this staff and month already exists");
  const rec: SalaryRecord = r ?? { id: uid(), staffId, month: ms, status: "Draft", base: 0, allow: 0, gross: 0, pf: 0, tds: 0, net: 0, days: 0, noAtt: false };
  Object.assign(rec, { base: b, allow: a, gross: b + a, pf, tds, net: b + a - pf - tds, days, noAtt: false });
  if (!r) list.push(rec);
}

export function approveSalary(db: DB, id: string) {
  requirePerm(db, "payroll.run");
  const r = salaryOf(db).find((x) => x.id === id);
  if (!r) throw new Error("Salary record not found");
  r.status = "Approved";
}

export function deleteDraft(db: DB, id: string) {
  const r = salaryOf(db).find((x) => x.id === id);
  if (!r) throw new Error("Salary record not found");
  if (r.status !== "Draft") throw new Error("Only draft salary records can be deleted");
  db.salary = salaryOf(db).filter((x) => x.id !== id);
}

/** Pays an approved salary from an account: posts a payment voucher (head 5001) and the matching cash / bank entry. */
export function paySalary(db: DB, id: string, accountId: string) {
  requirePerm(db, "payroll.run");
  const r = salaryOf(db).find((x) => x.id === id);
  if (!r) throw new Error("Salary record not found");
  const acc = accountId ? accountOf(db, accountId) : undefined;
  if (!acc) throw new FieldError("accountId", "Select an account");
  if (r.status !== "Approved") throw new Error("Only an approved salary can be paid");
  if (!(r.net > 0)) throw new Error("Net salary must be greater than zero to pay");
  const bal = acctBal(db, accountId);
  if (bal < r.net) throw new FieldError("accountId", `Insufficient balance in ${acc.name} (${inr2(bal)})`);
  const who = staffName(db, r.staffId);
  const v = {
    id: uid(), no: "PV" + nextSeq(db, "voucher", 4), type: "Payment", date: db.businessDate, accountId,
    narration: `Salary ${monthLabel(r.month)} – ${who}`, lines: [{ head: "5001", amount: r.net, narr: who }], total: r.net,
  };
  db.vouchers.push(v);
  addTxn(db, { accountId, dir: "out", amount: r.net, type: "Voucher Payment", ref: v.no, narration: v.narration, voucher: v.id });
  r.status = "Paid";
  r.paidOn = db.businessDate;
  r.voucher = v.no;
  return v.no;
}
