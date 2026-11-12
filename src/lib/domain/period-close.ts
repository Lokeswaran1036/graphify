/* End of day and period close. Closing locks the books: nothing can be posted on or before the closed date (see addTxn). */
import type { DB } from "../types";
import { acctBal } from "../engine";
import { dshow, uid } from "../utils";
import { pendingVoids } from "./approvals";
import { can } from "../permissions";

export const canClose = (db: DB) => can(db, "period.close");
export const closedThrough = (db: DB) => db.closedThrough ?? "";
export const closeLog = (db: DB) => [...(db.closeLog ?? [])].sort((a, b) => b.at.localeCompare(a.at));

export interface DayCheck {
  id: string;
  label: string;
  detail: string;
  /** A blocking check stops the close until it is fixed. */
  blocking: boolean;
  ok: boolean;
  href?: string;
}

/** What must be true before the books can be closed through `date`. */
export function closeChecks(db: DB, date: string): DayCheck[] {
  const voids = pendingVoids(db).length;
  const negative = db.accounts.filter((a) => a.active && acctBal(db, a.id, date) < -0.001);
  const pendingLoans = (db.loanReqs ?? []).filter((r: { status: string }) => r.status === "Pending").length;
  const futureTx = db.txns.filter((t) => t.date > date).length;
  return [
    { id: "voids", label: "Void requests waiting for approval", detail: voids ? `${voids} pending` : "None pending", blocking: true, ok: voids === 0, href: "/approvals" },
    { id: "neg", label: "Cash and bank balances", detail: negative.length ? `Negative: ${negative.map((a) => a.name).join(", ")}` : "No account is negative", blocking: true, ok: negative.length === 0, href: "/accounts" },
    { id: "loans", label: "Loan applications waiting for approval", detail: pendingLoans ? `${pendingLoans} pending (they do not move money)` : "None pending", blocking: false, ok: pendingLoans === 0, href: "/loans/approvals" },
    { id: "future", label: "Entries dated after the closing date", detail: futureTx ? `${futureTx} later entries stay open` : "None", blocking: false, ok: futureTx === 0 },
  ];
}

export function closePeriod(d: DB, through: string, note = "") {
  if (!canClose(d)) throw new Error("Your role is not allowed to close the books");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(through)) throw new Error("Pick the date to close through");
  if (through > d.businessDate) throw new Error("You cannot close a date after the business date");
  if (d.closedThrough && through <= d.closedThrough) throw new Error(`The books are already closed through ${dshow(d.closedThrough)}`);
  const bad = closeChecks(d, through).filter((c) => c.blocking && !c.ok);
  if (bad.length) throw new Error(`Fix this first: ${bad.map((c) => c.label).join("; ")}`);
  d.closedThrough = through;
  (d.closeLog ??= []).push({ id: uid(), kind: "Close", through, by: d.user.name, at: new Date().toISOString(), note: note.trim() });
}

export function reopenPeriod(d: DB, to: string, reason: string) {
  if (d.user.role !== "Admin") throw new Error("Only an Admin can reopen a closed period");
  if (!d.closedThrough) throw new Error("No period is closed");
  if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error("Pick the new closing date, or leave it empty to open everything");
  if (to && to >= d.closedThrough) throw new Error("The new date must be earlier than the current closing date");
  if (reason.trim().length < 3) throw new Error("Enter a reason for reopening (at least 3 characters)");
  (d.closeLog ??= []).push({ id: uid(), kind: "Reopen", through: to || "", by: d.user.name, at: new Date().toISOString(), note: reason.trim() });
  d.closedThrough = to || undefined;
}
