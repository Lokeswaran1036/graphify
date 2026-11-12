/* The business date: the day every due date, overdue count, dashboard and new entry is measured on.
   By default it follows the calendar automatically; a company can switch to manual control (end-of-day roll). */
import type { DB } from "../types";

/** The device's calendar date as YYYY-MM-DD (local time, not UTC). */
export const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** True unless the company chose to manage the business date by hand. */
export const autoBusinessDate = (db: DB): boolean => db.policy?.autoBusinessDate !== false;

/** The latest date on any recorded transaction, payment or disbursement. */
export function lastActivityDate(db: DB): string {
  return [...db.txns.map((t) => t.date), ...db.payments.map((p) => p.date), ...db.loans.map((l) => l.disbDate)].filter(Boolean).sort().pop() ?? "";
}

/**
 * The date the business date should move to so it matches the calendar, or null when nothing should change:
 * manual mode, already today, or today is earlier than work already recorded (the device clock is wrong, so it
 * never moves behind recorded activity).
 */
export function syncTarget(db: DB, today: string): string | null {
  if (!autoBusinessDate(db)) return null;
  if (db.businessDate === today) return null;
  const last = lastActivityDate(db);
  if (last && today < last) return null;
  return today;
}
