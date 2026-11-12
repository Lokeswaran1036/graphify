import { attendanceWindowProblem } from "@/lib/domain/policy-rules";
import type { Attendance, DB } from "@/lib/types";
import { isIso, pd } from "@/lib/utils";

export const ATT_STATUSES = ["Present", "Absent", "HalfDay", "Leave", "Holiday"] as const;
export type AttStatus = (typeof ATT_STATUSES)[number];
export const ATT_CODE: Record<AttStatus | "WO", string> = { Present: "P", Absent: "A", HalfDay: "H", Leave: "L", Holiday: "HO", WO: "WO" };
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const attKey = (staffId: string, date: string) => `${staffId}|${date}`;
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export interface Cell {
  date: string;
  status: AttStatus | "WO" | "";
  att?: Attendance;
}

/** What a grid cell shows: the marked attendance, else a weekly off, else unmarked. */
export function cellOf(db: DB, staffId: string, date: string): Cell {
  const att = db.attendance[attKey(staffId, date)];
  if (att) return { date, status: att.status as AttStatus, att };
  if (db.weeklyOff.includes(pd(date).getUTCDay())) return { date, status: "WO" };
  return { date, status: "" };
}

export function markAttendance(db: DB, staffId: string, date: string, a: { status: string; in: string; out: string; remarks: string }) {
  if (!isIso(date)) throw new Error("Invalid date");
  if (date > db.businessDate) throw new Error("Cannot mark attendance for a future date");
  if (!(ATT_STATUSES as readonly string[]).includes(a.status)) throw new Error("Select a status");
  if (a.in && a.out && a.out <= a.in) throw new Error("Out time must be after in time");
  const win = attendanceWindowProblem(db, a);
  if (win) throw new Error(win);
  db.attendance[attKey(staffId, date)] = { status: a.status, in: a.in, out: a.out, remarks: a.remarks };
}

export function clearAttendance(db: DB, staffId: string, date: string) {
  delete db.attendance[attKey(staffId, date)];
}

export function saveWeeklyOff(db: DB, days: number[]) {
  db.weeklyOff = [...days].sort((a, b) => a - b);
}
