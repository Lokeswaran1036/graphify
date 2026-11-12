import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind class names, resolving conflicts. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/* ------------------------------------------------------------------ numbers */
/** Lenient number parser: "1,250.50" -> 1250.5, anything unparseable -> 0. */
export const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const money = (n: number) => Math.round(n);

/** Indian-grouped rupee amount. inr(1234567) -> ₹12,34,567 */
export const inr = (v: unknown, decimals = 0) =>
  "₹" +
  Number(v || 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
export const inr2 = (v: unknown) => inr(v, 2);
/** Compact amount for tiles: ₹1.7L, ₹2.4Cr */
export const inrShort = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e7) return `₹${(v / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  return inr(v);
};
export const pct = (v: number, d = 1) => `${(Number.isFinite(v) ? v : 0).toFixed(d)}%`;

/* -------------------------------------------------------------------- dates
   All dates in the data model are ISO "YYYY-MM-DD" strings handled in UTC so
   that results never depend on the viewer's time zone. */
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const pd = (s: string) => new Date(s + "T00:00:00Z");
export const fd = (d: Date) => d.toISOString().slice(0, 10);
export const isIso = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(+pd(s));
/** 18 Jun 2026 */
export const dshow = (s?: string | null) => {
  if (!s || !isIso(s)) return "—";
  const d = pd(s);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
/** 18-Jun-26 */
export const dshort = (s?: string | null) => {
  if (!s || !isIso(s)) return "—";
  const d = pd(s);
  return `${String(d.getUTCDate()).padStart(2, "0")}-${MONTHS[d.getUTCMonth()]}-${String(d.getUTCFullYear()).slice(2)}`;
};
export const daysBetween = (a: string, b: string) => Math.round((+pd(b) - +pd(a)) / 864e5);
export const addDays = (s: string, n: number) =>
  fd(new Date(+pd(s) + Math.max(-2e6, Math.min(2e6, Number(n) || 0)) * 864e5));
export const weekday = (s: string) => pd(s).toLocaleDateString("en", { weekday: "long", timeZone: "UTC" });
export const monthLabel = (ym: string) => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;

/* -------------------------------------------------------------------- misc */
export const uid = () => Math.random().toString(36).slice(2, 9);
export const initials = (name: string) =>
  String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

/** Triggers a browser download for generated text content. */
export function download(filename: string, text: string, mime = "text/csv;charset=utf-8") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** CSV cell escaping. */
export const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
