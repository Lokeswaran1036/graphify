/* Accounting-policy rules that several screens enforce: back-dating, attendance window and GPS capture. */
import type { DB } from "../types";
import { addDays, dshow } from "../utils";

export const DEFAULT_BACKDATE_DAYS = 30;

export const backDateLimit = (db: DB): number => {
  const n = Number(db.policy.backDateDays ?? DEFAULT_BACKDATE_DAYS);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_BACKDATE_DAYS;
};
/** Earliest date a loan / disbursement / payment may carry. */
export const backDateFloor = (db: DB): string => addDays(db.businessDate, -backDateLimit(db));

/** Message when `date` is older than the back-date window, otherwise null. */
export function backDateProblem(db: DB, date: string | undefined, label: string): string | null {
  if (!date) return null;
  const floor = backDateFloor(db);
  if (date >= floor) return null;
  const n = backDateLimit(db);
  return `${label} cannot be earlier than ${dshow(floor)} (the back-date window is ${n === 0 ? "today only" : `${n} day${n === 1 ? "" : "s"}`})`;
}

/** Attendance time-window rule: message when `in` / `out` fall outside the allowed window for a non-admin user, otherwise null. */
export function attendanceWindowProblem(db: DB, a: { in?: string; out?: string }): string | null {
  const w = db.policy.attWindow;
  if (!w?.on || db.user.role === "Admin") return null;
  const within = (t: string, from: string, to: string) => (!from || t >= from) && (!to || t <= to);
  if (a.in && !within(a.in, w.inFrom, w.inTo)) return `Check-in time must be between ${w.inFrom || "00:00"} and ${w.inTo || "23:59"} (attendance time window)`;
  if (a.out && !within(a.out, w.outFrom, w.outTo)) return `Check-out time must be between ${w.outFrom || "00:00"} and ${w.outTo || "23:59"} (attendance time window)`;
  return null;
}

export interface GeoFix {
  lat: number;
  lng: number;
  acc?: number;
}

/** Current GPS position (browser prompt). Rejects with a user-readable message. */
export function getPosition(timeoutMs = 10000): Promise<GeoFix> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return reject(new Error("This device cannot provide a GPS location"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
      (e) => reject(new Error(e.code === 1 ? "Location permission was denied. Allow location to record collections (accounting policy)" : "Could not get your GPS location: try again outdoors or check location settings")),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
    );
  });
}
