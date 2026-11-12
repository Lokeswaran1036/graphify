/* Identity and credit checks kept on the member.
   These validate the numbers (Aadhaar checksum, PAN pattern) and record a credit-bureau score that staff enter from a report they pulled.
   They do not contact UIDAI, NSDL or any bureau: a live check needs an agreement with such a provider. */
import type { Bureau, DB, Member } from "../types";
import { daysBetween } from "../utils";

export const MIN_BUREAU_SCORE = 650;
export const BUREAU_VALID_DAYS = 90;
export const BUREAUS = ["CIBIL", "CRIF High Mark", "Equifax", "Experian"] as const;

/* Verhoeff checksum tables, as used by Aadhaar numbers. */
const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** An Aadhaar number is 12 digits, never starts with 0 or 1, and its last digit is a Verhoeff check digit. */
export function aadhaarValid(n: string): boolean {
  const s = n.replace(/\s/g, "");
  if (!/^[2-9]\d{11}$/.test(s)) return false;
  let c = 0;
  [...s].reverse().forEach((ch, i) => { c = D[c][P[i % 8][Number(ch)]]; });
  return c === 0;
}

const PAN_HOLDER: Record<string, string> = { P: "Individual", C: "Company", H: "Hindu undivided family", F: "Firm", A: "Association", T: "Trust", B: "Body of individuals", L: "Local authority", J: "Artificial juridical person", G: "Government" };
/** PAN: five letters, four digits, a letter; the fourth letter says what kind of holder it is. */
export function panCheck(p: string): { ok: boolean; holder?: string } {
  const s = p.trim().toUpperCase();
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(s)) return { ok: false };
  const holder = PAN_HOLDER[s[3]];
  return holder ? { ok: true, holder } : { ok: false };
}

export interface IdentityInput {
  memberId: string;
  aadhaar: string;
  pan: string;
  bureau: string;
  score: string;
  enquiryDate: string;
  ref: string;
}

export function saveIdentity(d: DB, i: IdentityInput) {
  const m = d.members.find((x) => x.id === i.memberId) as (Member & { aadhaarFull?: string }) | undefined;
  if (!m) throw new Error("Member not found");
  const aad = i.aadhaar.replace(/\s/g, "");
  const pan = i.pan.trim().toUpperCase();
  if (aad && !aadhaarValid(aad)) throw new Error("This is not a valid Aadhaar number (12 digits with a correct check digit)");
  if (pan && !panCheck(pan).ok) throw new Error("This is not a valid PAN (like ABCDE1234F)");
  if (aad) {
    if (d.members.some((x) => x.id !== m.id && (x as { aadhaarFull?: string }).aadhaarFull === aad)) throw new Error("Another member already has this Aadhaar number");
    m.aadhaarFull = aad;
    m.aadhaar = "****" + aad.slice(-4);
  }
  if (pan) {
    if (d.members.some((x) => x.id !== m.id && x.pan === pan)) throw new Error("Another member already has this PAN");
    m.pan = pan;
  }
  const now = new Date().toISOString();
  m.idChecks = { ...(m.idChecks ?? {}), ...(aad ? { aadhaar: { at: now, by: d.user.name } } : {}), ...(pan ? { pan: { at: now, by: d.user.name } } : {}) };
  if (i.score.trim() !== "") {
    const score = Number(i.score);
    if (!Number.isInteger(score) || score < 300 || score > 900) throw new Error("A bureau score is a whole number from 300 to 900");
    if (!BUREAUS.includes(i.bureau as (typeof BUREAUS)[number])) throw new Error("Select the bureau");
    if (!i.enquiryDate) throw new Error("Enter the date of the bureau report");
    if (i.enquiryDate > d.businessDate) throw new Error("The report date cannot be in the future");
    m.bureau = { bureau: i.bureau, score, date: i.enquiryDate, ref: i.ref.trim(), by: d.user.name };
  }
}

export interface BureauView { record: Bureau; ageDays: number; stale: boolean; passes: boolean }
export function bureauView(d: DB, m: Member): BureauView | null {
  if (!m.bureau) return null;
  const age = Math.max(0, daysBetween(m.bureau.date, d.businessDate));
  return { record: m.bureau, ageDays: age, stale: age > BUREAU_VALID_DAYS, passes: m.bureau.score >= MIN_BUREAU_SCORE };
}
