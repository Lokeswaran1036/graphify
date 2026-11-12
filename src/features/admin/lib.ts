/* Administration rules: company, branches, users, designations, business date, goals and accounting policy.
   Mutators take a draft DB (use inside `useDB.getState().update`) and throw Error / FieldError with a user-readable message. */
import { PERMISSIONS } from "@/lib/permissions";
import type { Company, DB, Policy, Staff } from "@/lib/types";
import { activeLoans } from "@/lib/engine";
import { FieldError } from "@/lib/domain/form-errors";
import { localIso, syncTarget } from "@/lib/domain/business-date";
import { addDays, num, uid } from "@/lib/utils";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const FULL_ROLE = "Admin";

/* ------------------------------------------------------------------ company */
export interface CompanyInput {
  code: string;
  name: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  license: string;
  active: boolean;
  features: Record<string, boolean>;
}

export const isGstin = (v: string) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(v);
export const isPan = (v: string) => /^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(v);

/** First validation problem of the company form, or null. */
export function companyProblem(i: CompanyInput): FieldError | null {
  const t = (s: string) => s.trim();
  if (t(i.name).length < 2) return new FieldError("name", "Company name is required (at least 2 characters)");
  if (!t(i.code)) return new FieldError("code", "Company code is required");
  if (t(i.phone) && !/^[0-9+\-\s]{7,15}$/.test(t(i.phone))) return new FieldError("phone", "Enter a valid phone number");
  if (t(i.email) && !EMAIL.test(t(i.email))) return new FieldError("email", "Enter a valid email address");
  if (t(i.gstin) && !isGstin(t(i.gstin))) return new FieldError("gstin", "Invalid GSTIN format");
  if (t(i.pan) && !isPan(t(i.pan))) return new FieldError("pan", "Invalid PAN format");
  return null;
}

export function saveCompany(db: DB, i: CompanyInput) {
  const problem = companyProblem(i);
  if (problem) throw problem;
  const t = (s: string) => s.trim();
  const features = { ...i.features };
  if (!features.credit) {
    features.equifax = false;
    features.crif = false;
  }
  Object.assign(db.company, {
    code: t(i.code), name: t(i.name), tagline: t(i.tagline), address: t(i.address), city: t(i.city), state: t(i.state), phone: t(i.phone),
    email: t(i.email), gstin: t(i.gstin).toUpperCase(), pan: t(i.pan).toUpperCase(), license: t(i.license), active: i.active, features,
  } satisfies Partial<Company>);
}

/* ------------------------------------------------------------------ branches */
export interface BranchInput {
  type: string;
  code: string;
  name: string;
  manager: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  active: boolean;
}

/** Why a branch cannot be disabled, or "". */
export function disableBlock(db: DB, branchId: string): string {
  if (activeLoans(db).some((l) => l.branchId === branchId)) return "Branch has active loans - cannot disable";
  if (db.branches.filter((b) => b.active).length === 1) return "At least one branch must stay active";
  return "";
}

export function saveBranch(db: DB, i: BranchInput, editId?: string) {
  const t = (s: string) => s.trim();
  const code = t(i.code);
  const name = t(i.name);
  if (!code) throw new FieldError("code", "Branch code is required");
  if (name.length < 2) throw new FieldError("name", "Branch name is required (at least 2 characters)");
  if (t(i.phone) && !/^[0-9]{10,12}$/.test(t(i.phone))) throw new FieldError("phone", "Phone must be 10 to 12 digits");
  if (t(i.email) && !EMAIL.test(t(i.email))) throw new FieldError("email", "Enter a valid email address");
  if (db.branches.some((x) => x.id !== editId && x.code.toLowerCase() === code.toLowerCase())) throw new FieldError("code", "Branch code already exists");
  if (db.branches.some((x) => x.id !== editId && x.name.toLowerCase() === name.toLowerCase())) throw new FieldError("name", "A branch with this name already exists");
  const existing = editId ? db.branches.find((b) => b.id === editId) : undefined;
  if (editId && !existing) throw new Error("Branch not found");
  if (existing && existing.active && !i.active) {
    const why = disableBlock(db, existing.id);
    if (why) throw new FieldError("active", why);
  }
  const fields = { type: i.type, code, name, manager: t(i.manager), phone: t(i.phone), email: t(i.email), city: t(i.city), address: t(i.address), active: i.active };
  if (existing) {
    Object.assign(existing, fields);
    return;
  }
  const branch = { id: uid(), ...fields };
  db.branches.push(branch);
  db.accounts.push({ id: uid(), name: branch.name + "-Branch-Cash Drawer", kind: "Cash", branchId: branch.id, accNo: "", opening: 0, active: true });
}

export function toggleBranch(db: DB, id: string) {
  const b = db.branches.find((x) => x.id === id);
  if (!b) throw new Error("Branch not found");
  if (b.active) {
    const why = disableBlock(db, id);
    if (why) throw new Error(why);
  }
  b.active = !b.active;
}

/* ------------------------------------------------------------------ users (staff accounts) */
export interface StaffInput {
  name: string;
  designation: string;
  role: string;
  branchId: string;
  ctc: string;
  active: boolean;
  username?: string;
  mobile?: string;
  email?: string;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20);
/** A free username derived from the name (adds a number when taken). */
export function suggestUsername(db: DB, name: string, ignoreId?: string): string {
  const base = slug(name) || "user";
  let u = base;
  for (let n = 2; db.staff.some((x) => x.id !== ignoreId && (x.username ?? slug(x.name)) === u); n++) u = base + n;
  return u;
}

export function saveStaff(db: DB, i: StaffInput, editId?: string) {
  const name = i.name.trim();
  const ctc = num(i.ctc);
  if (name.length < 2 || name.length > 60) throw new FieldError("name", "Name must be 2 to 60 characters");
  if (db.staff.some((x) => x.id !== editId && x.name.toLowerCase() === name.toLowerCase())) throw new FieldError("name", "Another staff member already has this name");
  if (!(ctc >= 0) || ctc > 10000000 || (i.ctc.trim() !== "" && !isFinite(Number(i.ctc)))) throw new FieldError("ctc", "CTC must be between 0 and 1,00,00,000");
  if (!db.branches.some((b) => b.id === i.branchId)) throw new FieldError("branchId", "Select a branch");
  if (!i.designation || !i.role) throw new FieldError(i.designation ? "role" : "designation", "Select designation and role");
  const username = (i.username ?? "").trim().toLowerCase() || suggestUsername(db, name, editId);
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new FieldError("username", "Username: 3 to 30 letters, numbers, dot, dash or underscore");
  if (db.staff.some((x) => x.id !== editId && (x.username ?? slug(x.name)) === username)) throw new FieldError("username", "This username is already taken");
  const mobile = (i.mobile ?? "").replace(/[\s-]/g, "");
  if (mobile && !/^\+?[0-9]{10,13}$/.test(mobile)) throw new FieldError("mobile", "Enter a valid mobile number (10 to 13 digits)");
  const email = (i.email ?? "").trim();
  if (email && !EMAIL.test(email)) throw new FieldError("email", "Enter a valid email address");
  if (email && db.staff.some((x) => x.id !== editId && x.email?.trim().toLowerCase() === email.toLowerCase())) throw new FieldError("email", "Another user already has this email");
  const fields = { name, designation: i.designation, role: i.role, branchId: i.branchId, ctc, active: i.active, username, mobile, email };
  const existing = editId ? db.staff.find((s) => s.id === editId) : undefined;
  if (editId && !existing) throw new Error("User not found");
  if (existing) {
    if (existing.role === FULL_ROLE && existing.active && (i.role !== FULL_ROLE || !i.active) && !db.staff.some((x) => x.id !== existing.id && x.role === FULL_ROLE && x.active))
      throw new FieldError("role", "This is the only active Admin: keep at least one");
    if (existing.name === db.user.name && !i.active) throw new FieldError("active", "You cannot deactivate the signed-in user");
    const renamedSelf = existing.name === db.user.name && existing.name !== name;
    Object.assign(existing, fields);
    if (renamedSelf) db.user.name = name;
  } else db.staff.push({ id: uid(), ...fields } satisfies Staff);
}

const STAFF_REFS: [string, string][] = [["loans", "agentId"], ["groups", "agentId"], ["salary", "staffId"], ["leaves", "staffId"], ["docs", "staffId"], ["transfers", "staffId"]];

export function staffDeleteBlock(db: DB, s: Staff): string {
  if (s.name === db.user.name) return "You cannot delete the signed-in user";
  const used = STAFF_REFS.find(([k, f]) => ((db as unknown as Record<string, Record<string, unknown>[] | undefined>)[k] ?? []).some((x) => x[f] === s.id));
  return used ? `${s.name} is referenced by existing ${used[0]} - mark inactive instead of deleting` : "";
}

export function deleteStaff(db: DB, id: string) {
  const s = db.staff.find((x) => x.id === id);
  if (!s) throw new Error("User not found");
  const why = staffDeleteBlock(db, s);
  if (why) throw new Error(why);
  db.staff = db.staff.filter((x) => x.id !== id);
}

/* ------------------------------------------------------------------ designations */
export function addDesignation(db: DB, raw: string) {
  const v = raw.trim();
  if (!v) throw new FieldError("name", "Enter a designation");
  if (v.length > 60) throw new FieldError("name", "Designation is too long (maximum 60 characters)");
  if (db.designations.some((d) => d.toLowerCase() === v.toLowerCase())) throw new FieldError("name", "Already exists");
  db.designations.push(v);
}

export function deleteDesignation(db: DB, name: string) {
  if (db.staff.some((s) => s.designation === name)) throw new Error("In use by staff");
  db.designations = db.designations.filter((x) => x !== name);
}

/* ------------------------------------------------------------------ settings */
/** Moves the business date by whole days; everything in the app is driven by it. */
export function rollBusinessDate(db: DB, days: number) {
  db.businessDate = addDays(db.businessDate, days);
  return db.businessDate;
}

export const GOAL_FIELDS = [
  { key: "disbursement", label: "Disbursement (₹)", max: 1e11 },
  { key: "collection", label: "Collection (₹)", max: 1e11 },
  { key: "newCustomers", label: "New customers", max: 1e11 },
  { key: "npa", label: "Max PAR %", max: 100 },
  { key: "margin", label: "Operating margin %", max: 100 },
] as const;
export type GoalKey = (typeof GOAL_FIELDS)[number]["key"];

export function saveGoals(db: DB, input: Record<GoalKey, string>) {
  for (const f of GOAL_FIELDS) {
    const raw = input[f.key].trim();
    if (raw === "" || !isFinite(Number(raw)) || Number(raw) < 0 || Number(raw) > f.max)
      throw new FieldError(f.key, f.max === 100 ? "Enter a number from 0 to 100" : "Goals must be numbers of at least 0");
  }
  for (const f of GOAL_FIELDS) db.goals[f.key] = num(input[f.key]);
}

export type PolicyInput = Pick<Policy, "cgt" | "loanVoid" | "sundayRule" | "insurance" | "gstFees"> &
  Required<Pick<Policy, "backDateDays" | "requireApproval" | "voidNeedsApproval" | "gpsOnCollect" | "goldRecalcInterest" | "attWindow" | "autoBusinessDate" | "branchScope">>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function savePolicy(db: DB, p: PolicyInput) {
  const days = Number(p.backDateDays);
  if (!Number.isInteger(days) || days < 0 || days > 365) throw new FieldError("backDateDays", "Back-date window must be a whole number of days from 0 to 365");
  const w = p.attWindow;
  if (w.on) {
    for (const [k, v] of Object.entries({ inFrom: w.inFrom, inTo: w.inTo, outFrom: w.outFrom, outTo: w.outTo })) {
      if (v && !TIME.test(v)) throw new FieldError("attWindow", `Enter ${k.replace(/([A-Z])/g, " $1").toLowerCase()} as a time (HH:MM)`);
    }
    if (w.inFrom && w.inTo && w.inTo < w.inFrom) throw new FieldError("attWindow", "Check-in window must end after it starts");
    if (w.outFrom && w.outTo && w.outTo < w.outFrom) throw new FieldError("attWindow", "Check-out window must end after it starts");
    if (!w.inFrom && !w.inTo && !w.outFrom && !w.outTo) throw new FieldError("attWindow", "Enter at least one time limit, or switch the window off");
  }
  Object.assign(db.policy, { ...p, backDateDays: days });
  const to = syncTarget(db, localIso(new Date()));
  if (to) db.businessDate = to; // switching automatic on takes effect straight away
  return true;
}


/* ------------------------------------------------------------------ roles & access */
export function addRole(db: DB, nameRaw: string, descRaw: string) {
  const name = nameRaw.trim();
  if (name.length < 2 || name.length > 40) throw new FieldError("name", "Role name must be 2 to 40 characters");
  if (db.roles.some(([r]) => r.toLowerCase() === name.toLowerCase())) throw new FieldError("name", "A role with this name already exists");
  db.roles.push([name, descRaw.trim() || "Custom role"]);
}

export function roleDeleteBlock(db: DB, role: string): string {
  if (role === "Admin") return "The Admin role cannot be deleted";
  const n = db.staff.filter((s) => s.role === role).length;
  return n ? `${n} user${n === 1 ? " is" : "s are"} still assigned to ${role}: move them to another role first` : "";
}

export function deleteRole(db: DB, role: string) {
  const why = roleDeleteBlock(db, role);
  if (why) throw new Error(why);
  db.roles = db.roles.filter(([r]) => r !== role);
  if (db.access) delete db.access[role];
  return true;
}

/** Stores the menu paths a role may NOT open. Admin always keeps full access. */
export function savePerms(db: DB, role: string, perms: string[]) {
  if (db.user.role !== "Admin") throw new Error("Only an Admin can change what a role may do");
  if (role === "Admin") throw new Error("Admin can always do everything");
  if (!db.roles.some(([r]) => r === role)) throw new Error("Role not found");
  const valid = new Set(Object.keys(PERMISSIONS));
  if (perms.some((p) => !valid.has(p))) throw new Error("Unknown action");
  (db.perms ??= {})[role] = [...new Set(perms)];
  return true;
}
export function resetPerms(db: DB, role: string) {
  if (db.user.role !== "Admin") throw new Error("Only an Admin can change what a role may do");
  if (db.perms) delete db.perms[role];
  return true;
}

export function saveAccess(db: DB, role: string, denied: string[]) {
  if (role === "Admin") throw new Error("Admin always has full access");
  if (!db.roles.some(([r]) => r === role)) throw new Error("Role not found");
  (db.access ??= {})[role] = [...new Set(denied)].sort();
  return true;
}


/* ------------------------------------------------------------------ user account actions */
export function setStaffActive(db: DB, id: string, on: boolean) {
  const s = db.staff.find((x) => x.id === id);
  if (!s) throw new Error("User not found");
  if (!on) {
    if (s.name === db.user.name) throw new Error("You cannot disable the signed-in user");
    if (s.role === FULL_ROLE && !db.staff.some((x) => x.id !== id && x.role === FULL_ROLE && x.active)) throw new Error("This is the only active Admin: keep at least one");
  }
  s.active = on;
  return true;
}

export function setStaffOtp(db: DB, id: string, on: boolean) {
  const s = db.staff.find((x) => x.id === id);
  if (!s) throw new Error("User not found");
  if (on && !(s.mobile ?? "").trim()) throw new Error(`Add a mobile number for ${s.name} first (Edit user)`);
  s.otpLogin = on;
  return true;
}

/** The welcome note for a user. Nothing is sent from here: the admin copies it or opens it in their email app. */
export function welcomeNote(db: DB, s: Staff): { subject: string; body: string } {
  const company = db.company.name;
  const user = s.username ?? slug(s.name);
  return {
    subject: `Your ${company} account`,
    body: [
      `Hello ${s.name},`,
      "",
      `Your ${company} account is ready.`,
      `Username: ${user}`,
      `Role: ${s.role} · Branch: ${db.branches.find((b) => b.id === s.branchId)?.name ?? "—"}`,
      s.otpLogin ? `Sign in with the one-time password sent to ${s.mobile}.` : "Your administrator will share your first password separately.",
      "",
      "Please change your password after the first sign-in.",
      `— ${db.user.name}, ${company}`,
    ].join("\n"),
  };
}

export function markWelcome(db: DB, id: string) {
  const s = db.staff.find((x) => x.id === id);
  if (!s) throw new Error("User not found");
  s.welcomeAt = new Date().toISOString();
  return true;
}


/** Sets the business date to an exact day. It can never be earlier than the latest recorded activity. */
export function setBusinessDate(db: DB, iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(+new Date(iso + "T00:00:00Z"))) throw new Error("Enter a valid date");
  const last = [
    ...db.txns.map((t) => t.date),
    ...db.payments.map((p) => p.date),
    ...db.loans.map((l) => l.disbDate),
  ].filter(Boolean).sort().pop();
  if (last && iso < last) throw new Error(`The business date cannot be earlier than the latest recorded activity (${last})`);
  db.businessDate = iso;
  return true;
}


/** Switches the business date between following today automatically and manual control. Turning automatic on moves it to today. */
export function setAutoBusinessDate(db: DB, on: boolean) {
  db.policy.autoBusinessDate = on;
  if (on) {
    const to = syncTarget(db, localIso(new Date()));
    if (to) db.businessDate = to;
  }
  return true;
}
