/* What each role may DO (menus are handled in access.ts). Checked inside the functions that change data, so a button
   that slips through still cannot post anything. Admin may do everything. A custom role gets the Field Agent set. */
import type { DB } from "./types";

export const PERMISSIONS = {
  "member.manage": { label: "Add and edit members", roles: ["Admin", "Branch Manager", "Field Agent"] },
  "loan.create": { label: "Create loan applications", roles: ["Admin", "Branch Manager", "Field Agent"] },
  "loan.approve": { label: "Approve or reject loans and voids", roles: ["Admin", "Branch Manager"] },
  "loan.disburse": { label: "Release loan money (disburse)", roles: ["Admin", "Branch Manager", "Accountant"] },
  "loan.manage": { label: "Void, foreclose, reschedule, top up", roles: ["Admin", "Branch Manager"] },
  "collection.record": { label: "Record collections and receipts", roles: ["Admin", "Branch Manager", "Field Agent", "Accountant"] },
  "finance.post": { label: "Post vouchers, transfers, deposits, chits, investors, bank reconciliation", roles: ["Admin", "Branch Manager", "Accountant"] },
  "payroll.run": { label: "Generate, approve and pay salaries", roles: ["Admin", "Accountant"] },
  "gold.disburse": { label: "Create gold loans", roles: ["Admin", "Branch Manager"] },
  "gold.config": { label: "Change gold schemes, products and rates", roles: ["Admin", "Branch Manager"] },
  "period.close": { label: "Close the books", roles: ["Admin", "Branch Manager"] },
} as const;

export type Permission = keyof typeof PERMISSIONS;
const KNOWN = ["Admin", "Branch Manager", "Field Agent", "Accountant"];

/** The role whose rules apply: custom roles are treated like a Field Agent. */
export const effectiveRole = (role: string) => (KNOWN.includes(role) ? role : "Field Agent");

/** The actions a role has by default (what applies until an Admin edits them). */
export const defaultPerms = (role: string): Permission[] =>
  role === "Admin" ? (Object.keys(PERMISSIONS) as Permission[]) : (Object.keys(PERMISSIONS) as Permission[]).filter((k) => (PERMISSIONS[k].roles as readonly string[]).includes(effectiveRole(role)));

/** The actions a role has now: what an Admin saved, else the defaults. Admin always has all of them. */
export const permsFor = (db: DB, role: string): Permission[] => (role === "Admin" ? defaultPerms("Admin") : ((db.perms?.[role] as Permission[] | undefined) ?? defaultPerms(role)));

export function can(db: DB, perm: Permission): boolean {
  return permsFor(db, db.user.role).includes(perm);
}

/** Throws a plain message when the signed-in role may not do this. Call at the top of a data-changing function. */
export function requirePerm(db: DB, perm: Permission) {
  if (!can(db, perm)) {
    throw new Error(`Your role (${db.user.role}) cannot do this: ${PERMISSIONS[perm].label.toLowerCase()}. Ask an Admin, or someone whose role allows it.`);
  }
}
