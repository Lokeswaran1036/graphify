import type { DB } from "@/lib/types";
import { addDays, daysBetween, pd, uid } from "@/lib/utils";
import { staffName } from "@/lib/engine";
import type { Leave, LeaveType } from "./types";

export const DEFAULT_LEAVE_TYPES: LeaveType[] = [
  { id: "lt1", name: "Casual Leave", max: 12, paid: true, active: true },
  { id: "lt2", name: "Sick Leave", max: 10, paid: true, active: true },
  { id: "lt3", name: "Loss of Pay", max: 30, paid: false, active: true },
];

export const leaveTypesOf = (db: DB): LeaveType[] => (db.leaveTypes as LeaveType[] | undefined) ?? DEFAULT_LEAVE_TYPES;
export const leavesOf = (db: DB): Leave[] => (db.leaves as Leave[] | undefined) ?? [];
export const typeName = (db: DB, id: string) => leaveTypesOf(db).find((t) => t.id === id)?.name ?? "—";

/** The staff record of the signed-in user (matched by name). */
export const myStaffId = (db: DB) => db.staff.find((s) => s.name === db.user.name)?.id ?? "";

export const alloc = (db: DB, sid: string, tid: string, y: string) =>
  db.leaveBal?.[`${sid}|${tid}|${y}`] ?? leaveTypesOf(db).find((t) => t.id === tid)?.max ?? 0;
const sumDays = (db: DB, sid: string, tid: string, y: string, status: string) =>
  leavesOf(db).filter((l) => l.staffId === sid && l.typeId === tid && l.status === status && l.from.startsWith(y)).reduce((a, l) => a + l.days, 0);
export const used = (db: DB, sid: string, tid: string, y: string) => sumDays(db, sid, tid, y, "Approved");
export const pending = (db: DB, sid: string, tid: string, y: string) => sumDays(db, sid, tid, y, "Pending");

/** Calendar days between the dates minus weekly-off days; a half day is 0.5 and only valid for one date (NaN otherwise). */
export function leaveDays(db: DB, from: string, to: string, half: boolean): number {
  if (half) return from === to ? 0.5 : NaN;
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (!db.weeklyOff.includes(pd(d).getUTCDay())) n++;
  return n;
}

export interface LeaveInput {
  typeId: string;
  from: string;
  to: string;
  half: boolean;
  reason: string;
}

const validDate = (db: DB, d: string) => !!d && !isNaN(+pd(d)) && d >= "2000-01-01" && d <= addDays(db.businessDate, 730);

export function applyLeave(d: DB, i: LeaveInput) {
  const me = myStaffId(d);
  const t = leaveTypesOf(d).find((x) => x.id === i.typeId);
  if (!t) throw new Error("Select a leave type");
  if (!me) throw new Error("Your user is not linked to a staff record - add yourself under Staff first");
  if (!validDate(d, i.from) || !validDate(d, i.to)) throw new Error("Enter valid From and To dates");
  if (i.to < i.from) throw new Error("To date cannot be before From date");
  if (daysBetween(i.from, i.to) > 365) throw new Error("A leave application cannot span more than a year");
  if (i.reason.length > 500) throw new Error("Reason is too long");
  const days = leaveDays(d, i.from, i.to, i.half);
  if (isNaN(days)) throw new Error("A half-day leave must be a single date");
  if (days <= 0) throw new Error("The selected dates are all weekly-off days");
  if (leavesOf(d).some((l) => l.staffId === me && ["Pending", "Approved"].includes(l.status) && l.from <= i.to && l.to >= i.from))
    throw new Error("You already have a leave overlapping these dates");
  const y = i.from.slice(0, 4);
  if (t.paid && days > alloc(d, me, t.id, y) - used(d, me, t.id, y) - pending(d, me, t.id, y)) throw new Error(`Insufficient ${t.name} balance`);
  (d.leaves ??= []).push({ id: uid(), staffId: me, typeId: t.id, from: i.from, to: i.to, half: i.half, days, reason: i.reason, status: "Pending", applied: d.businessDate } satisfies Leave);
}

const find = (d: DB, id: string) => {
  const l = leavesOf(d).find((x) => x.id === id);
  if (!l) throw new Error("Leave application not found");
  return l;
};

export function cancelLeave(d: DB, id: string) {
  const l = find(d, id);
  if (l.status !== "Pending") throw new Error("Only pending applications can be cancelled");
  l.status = "Cancelled";
}

export function rejectLeave(d: DB, id: string) {
  const l = find(d, id);
  if (l.status !== "Pending") throw new Error("This application is no longer pending");
  l.status = "Rejected";
}

/** Approves and writes Leave / HalfDay attendance for every working day in the range. */
export function approveLeave(d: DB, id: string) {
  const l = find(d, id);
  if (l.status !== "Pending") throw new Error("This application is no longer pending");
  const t = leaveTypesOf(d).find((x) => x.id === l.typeId);
  const y = l.from.slice(0, 4);
  if (t?.paid && l.days > alloc(d, l.staffId, t.id, y) - used(d, l.staffId, t.id, y)) throw new Error("Staff no longer has enough balance");
  l.status = "Approved";
  l.by = d.user.name;
  for (let day = l.from; day <= l.to; day = addDays(day, 1)) {
    if (!d.weeklyOff.includes(pd(day).getUTCDay())) d.attendance[`${l.staffId}|${day}`] = { status: l.half ? "HalfDay" : "Leave", in: "", out: "", remarks: "Approved leave" };
  }
  return staffName(d, l.staffId);
}

export interface LeaveTypeInput {
  name: string;
  max: number;
  paid: boolean;
  active: boolean;
}

export function saveLeaveType(d: DB, editingId: string | null, i: LeaveTypeInput) {
  const types = (d.leaveTypes ??= structuredClone(DEFAULT_LEAVE_TYPES)) as LeaveType[];
  const n = i.name.trim();
  if (n.length < 2 || n.length > 40) throw new Error("Leave type name must be 2 to 40 characters");
  if (!Number.isFinite(i.max)) throw new Error("Enter the maximum days per year");
  if (i.max > 366) throw new Error("Max days per year cannot exceed 366");
  if (i.max < 0) throw new Error("Max days cannot be negative");
  if (types.some((x) => x.id !== editingId && x.name.toLowerCase() === n.toLowerCase())) throw new Error("A leave type with this name exists");
  const rec = editingId ? types.find((x) => x.id === editingId) : undefined;
  if (rec) Object.assign(rec, { name: n, max: i.max, paid: i.paid, active: i.active });
  else types.push({ id: uid(), name: n, max: i.max, paid: i.paid, active: i.active });
}

export function deleteLeaveType(d: DB, id: string) {
  if (leavesOf(d).some((l) => l.typeId === id)) throw new Error("Leave applications exist for this type – deactivate it instead");
  d.leaveTypes = leaveTypesOf(d).filter((x) => x.id !== id);
}

/** Sets every active staff member's allocation for the current year to each active type's maximum. */
export function seedBalances(d: DB): { count: number; year: string } {
  const year = d.businessDate.slice(0, 4);
  const bal = (d.leaveBal ??= {});
  let count = 0;
  for (const s of d.staff.filter((x) => x.active)) {
    for (const t of leaveTypesOf(d).filter((x) => x.active)) {
      bal[`${s.id}|${t.id}|${year}`] = t.max;
      count++;
    }
  }
  return { count, year };
}
