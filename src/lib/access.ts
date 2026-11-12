/* Role-based menu access. Admin always sees everything; other roles lose the menu paths listed in db.access[role]. */
import type { DB } from "./types";
import { NAV, HUB, type NavGroup } from "./nav";

export const FULL_ACCESS_ROLE = "Admin";
/** Pages every signed-in user can open whatever their role. */
const ALWAYS = new Set<string>([HUB.href, "/dashboard"]);

/* Starting menus per role, used until an Admin saves that role's access under Roles & Access. */
const ADMIN_ONLY = ["/users", "/roles", "/policy", "/settings", "/companies", "/designations"];
const base = (href: string) => href.split("?")[0];

/** Pages a Field Agent works with: members, loan applications, collections, groups, attendance and leave, their own reports. */
const FIELD_AGENT_ALLOW = new Set([
  "/dashboard", "/daily", "/members", "/members/new", "/loans", "/loans/new", "/loans/group-batch", "/loans/group-batches", "/emis",
  "/collection", "/collection-sheet", "/collection/overdue", "/collection/board", "/collection/batches", "/field-route",
  "/groups", "/groups/new", "/cgt/schedule", "/cgt/register",
  "/report/sched", "/report/pending", "/report/kyc", "/report/agent", "/report/dcb", "/report/dcb-member", "/report/group-perf", "/report/cgt-grt",
  "/attendance", "/leave", "/staffperf",
  "/gold/dashboard", "/gold/loans", "/gold/payments", "/gold/receipts",
]);

/** Pages an Accountant works with: money in and out, reports, payroll, disbursement after approval. */
const ACCOUNTANT_ALLOW = new Set([
  "/dashboard", "/executive", "/daily", "/members", "/loans", "/loans/bulk-disburse", "/mandates", "/emis",
  "/collection", "/collection-sheet", "/collection/batches", "/groups",
  "/cashbook", "/daybook", "/accounts", "/ledger", "/voucher/receipt", "/voucher/payment", "/vouchers", "/transfer", "/coa", "/forecast", "/bank-recon", "/period-close",
  "/deposits", "/chits", "/investors",
  "/attendance", "/salary", "/salary-profiles", "/incentives", "/leave", "/leave-types",
  "/gold/dashboard", "/gold/loans", "/gold/payments", "/gold/receipts", "/gold/income", "/gold/forecast", "/gold/analytics", "/gold/reports",
]);
const ALL_REPORTS = (href: string) => href.startsWith("/report/");

function presetDenied(role: string): string[] {
  const items = NAV.flatMap((g) => g.items.map((i) => i.href));
  if (role === "Branch Manager") return ADMIN_ONLY; // everything in the branch except system administration
  if (role === "Accountant") return items.filter((h) => !ACCOUNTANT_ALLOW.has(base(h)) && !ALL_REPORTS(h));
  // Field Agent, and any custom role until it is configured
  return items.filter((h) => !FIELD_AGENT_ALLOW.has(base(h)));
}

/** Menu paths this role cannot open: what an Admin saved, else the starting set for the role. */
export const deniedFor = (db: DB, role: string): string[] => (role === FULL_ACCESS_ROLE ? [] : (db.access?.[role] ?? presetDenied(role)));
/** The starting set, to show what "reset to default" gives. */
export const defaultDenied = presetDenied;

/** True when `pathname` (a page or a detail page below it) is open to the signed-in user's role. */
export function canAccess(db: DB, pathname: string): boolean {
  const role = db.user.role;
  if (role === FULL_ACCESS_ROLE) return true;
  const denied = deniedFor(db, role);
  if (!denied.length) return true;
  // the most specific menu entry that contains this path decides
  let best = "";
  for (const g of NAV) for (const it of g.items) if ((pathname === base(it.href) || pathname.startsWith(base(it.href) + "/")) && it.href.length > best.length) best = it.href;
  if (!best || ALWAYS.has(best)) return true;
  // a page with several menu entries (/loans/new?cat=...) is open when any of its entries is open
  return !NAV.flatMap((g) => g.items).filter((it) => base(it.href) === base(best)).every((it) => denied.includes(it.href));
}

/** The menu as this user may see it: denied pages removed and groups left empty dropped. */
export function visibleNav(db: DB): NavGroup[] {
  const role = db.user.role;
  if (role === FULL_ACCESS_ROLE) return NAV;
  const denied = deniedFor(db, role);
  if (!denied.length) return NAV;
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => ALWAYS.has(i.href) || !denied.includes(i.href)) })).filter((g) => g.items.length > 0);
}
