/* Maker-checker requests that are not loan applications (those live in loan-requests.ts). Currently: loan disbursement voids. */
import type { DB, VoidRequest } from "../types";
import { uid } from "../utils";
import { permsFor } from "../permissions";
import { voidLoan } from "./loan-ops";

const isApprover = (db: DB, role: string) => permsFor(db, role).includes("loan.approve");

export const voidRequestsOf = (db: DB): VoidRequest[] => db.voidReqs ?? [];
export const pendingVoids = (db: DB) => voidRequestsOf(db).filter((r) => r.status === "Pending");

/** Active staff, other than `byName`, who may approve. */
export const otherApprovers = (db: DB, byName: string) => db.staff.filter((s) => s.active && isApprover(db, s.role) && s.name !== byName);

/** A different person must approve; when no one else can, the requester may (the screen says so). */
export function canDecide(db: DB, r: VoidRequest): { ok: boolean; selfApproval: boolean; why?: string } {
  if (!isApprover(db, db.user.role)) return { ok: false, selfApproval: false, why: "Your role is not allowed to approve or reject" };
  if (db.user.name !== r.by) return { ok: true, selfApproval: false };
  if (otherApprovers(db, r.by).length === 0) return { ok: true, selfApproval: true };
  return { ok: false, selfApproval: false, why: "You raised this request: another approver must decide it" };
}

export function requestVoid(d: DB, loanId: string, reason: string): VoidRequest {
  const l = d.loans.find((x) => x.id === loanId);
  if (!l || l.status !== "Active") throw new Error("Only an active loan can be voided");
  if (!d.policy.loanVoid) throw new Error("Voiding a disbursement is switched off in the accounting policy");
  if (d.payments.some((p) => p.loanId === l.id)) throw new Error("Cannot void: payments already collected against this loan");
  if (l.topupOf) throw new Error("Cannot void a top-up loan: it closed the previous loan");
  if (pendingVoids(d).some((r) => r.loanId === loanId)) throw new Error("A void request for this loan is already waiting for approval");
  const why = reason.trim();
  if (why.length < 3) throw new Error("Enter a reason for the void (at least 3 characters)");
  const r: VoidRequest = { id: uid(), loanId, loanNo: l.no, memberId: l.memberId, amount: l.netDisb ?? l.amount, reason: why, by: d.user.name, at: new Date().toISOString(), status: "Pending" };
  (d.voidReqs ??= []).push(r);
  return r;
}

export function decideVoid(d: DB, id: string, approve: boolean, note: string): VoidRequest {
  const r = (d.voidReqs ??= []).find((x) => x.id === id);
  if (!r) throw new Error("Request not found");
  if (r.status !== "Pending") throw new Error("This request has already been decided");
  const can = canDecide(d, r);
  if (!can.ok) throw new Error(can.why ?? "You cannot decide this request");
  if (!approve && note.trim().length < 3) throw new Error("Enter a reason for rejecting");
  if (approve) voidLoan(d, r.loanId); // throws (and rolls everything back) if the loan can no longer be voided
  r.status = approve ? "Approved" : "Rejected";
  r.decidedBy = d.user.name;
  r.decidedAt = new Date().toISOString();
  r.note = note.trim();
  return r;
}
