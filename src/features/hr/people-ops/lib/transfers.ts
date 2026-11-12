import type { DB } from "@/lib/types";
import { addDays, pd, uid } from "@/lib/utils";
import { branchName } from "@/lib/engine";
import type { Transfer } from "./types";

export const transfersOf = (db: DB): Transfer[] => (db.transfers as Transfer[] | undefined) ?? [];

export interface TransferInput {
  staffId: string;
  to: string;
  date: string;
  type: Transfer["type"];
  reason: string;
}

export function requestTransfer(d: DB, i: TransferInput) {
  const s = d.staff.find((x) => x.id === i.staffId);
  if (!s) throw new Error("Select a staff member");
  if (!d.branches.some((b) => b.id === i.to)) throw new Error("Select the destination branch");
  if (!i.date || isNaN(+pd(i.date)) || i.date < "2000-01-01" || i.date > addDays(d.businessDate, 366)) throw new Error("Enter a valid effective date");
  if (s.branchId === i.to) throw new Error("Staff is already in that branch");
  if (transfersOf(d).some((x) => x.staffId === s.id && x.status === "Pending")) throw new Error("This staff already has a pending transfer request");
  (d.transfers ??= []).push({ id: uid(), staffId: s.id, from: s.branchId, to: i.to, date: i.date, type: i.type, reason: i.reason, by: d.user.name, status: "Pending" } satisfies Transfer);
}

function lookup(d: DB, id: string) {
  const t = transfersOf(d).find((x) => x.id === id);
  const s = t && d.staff.find((x) => x.id === t.staffId);
  if (!t || !s) throw new Error("Transfer request not found");
  return { t, s };
}

/** Moves the staff member to the destination branch; refuses a stale request. */
export function approveTransfer(d: DB, id: string): string {
  const { t, s } = lookup(d, id);
  if (t.status !== "Pending") throw new Error("This request is no longer pending");
  if (s.branchId !== t.from) throw new Error("Staff is no longer in the “from” branch – reject and re-request");
  s.branchId = t.to;
  t.status = "Approved";
  return `${s.name} moved to ${branchName(d, t.to)}`;
}

export function rejectTransfer(d: DB, id: string) {
  const { t } = lookup(d, id);
  if (t.status !== "Pending") throw new Error("This request is no longer pending");
  t.status = "Rejected";
}

export function revertTransfer(d: DB, id: string) {
  const { t, s } = lookup(d, id);
  if (t.status !== "Approved" || t.type !== "Temporary" || t.reverted) throw new Error("This transfer cannot be reverted");
  s.branchId = t.from;
  t.reverted = true;
}
