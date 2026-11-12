import { requirePerm } from "@/lib/permissions";
import type { DB, Member } from "@/lib/types";
import { instDone, instOwed, loanStats, memberOf } from "@/lib/engine";
import { isIso, uid } from "@/lib/utils";

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const AADHAAR_VALID_RE = /^[2-9]\d{11}$/;

export interface MemberValues {
  name: string;
  mobile: string;
  branchId: string;
  dob: string;
  gender: string;
  occupation: string;
  address: string;
  city: string;
  pan: string;
  aadhaar: string;
  kyc: string;
}
export type MemberErrors = Partial<Record<keyof MemberValues, string>>;

export const memberToValues = (m?: Member, defaultBranch = ""): MemberValues => ({
  name: m?.name ?? "",
  mobile: m?.mobile ?? "",
  branchId: m?.branchId ?? defaultBranch,
  dob: m?.dob ?? "",
  gender: m?.gender ?? "",
  occupation: m?.occupation ?? "",
  address: m?.address ?? "",
  city: m?.city ?? "",
  pan: m?.pan ?? "",
  aadhaar: "",
  kyc: m?.kyc ?? "Pending",
});

/** Validates the registration form; returns a message per invalid field (empty object when valid). */
export function validateMember(db: DB, v: MemberValues, existingId?: string): MemberErrors {
  const e: MemberErrors = {};
  const name = v.name.trim();
  const mobile = v.mobile.trim();
  if (name.length < 2 || name.length > 80) e.name = "Name must be 2 to 80 characters";
  if (!/^[0-9]{10,12}$/.test(mobile)) e.mobile = "Mobile must be 10 to 12 digits";
  else if (db.members.some((x) => x.id !== existingId && x.mobile === mobile)) e.mobile = "Another member already uses this mobile number";
  if (v.dob && (!isIso(v.dob) || v.dob > db.businessDate || v.dob < "1900-01-01")) e.dob = "Enter a valid date of birth (not in the future)";
  if (!db.branches.some((b) => b.id === v.branchId)) e.branchId = "Select a branch";
  const pan = v.pan.toUpperCase().trim();
  if (pan && !PAN_RE.test(pan)) e.pan = "Invalid PAN format (AAAAA9999A)";
  const aad = v.aadhaar.replace(/\D/g, "");
  if (aad && aad.length !== 12) e.aadhaar = "Aadhaar must be 12 digits";
  return e;
}

/** Creates or updates a member (call inside store.update after validateMember). Returns the saved record. */
export function saveMember(db: DB, v: MemberValues, photo: string, existingId?: string): Member {
  requirePerm(db, "member.manage");
  const existing = existingId ? memberOf(db, existingId) : undefined;
  if (existingId && !existing) throw new Error("Member not found");
  const aad = v.aadhaar.replace(/\D/g, "");
  const fields = {
    name: v.name.trim(),
    mobile: v.mobile.trim(),
    branchId: v.branchId,
    dob: v.dob,
    gender: v.gender,
    occupation: v.occupation.trim(),
    address: v.address.trim(),
    city: v.city.trim(),
    pan: v.pan.toUpperCase().trim(),
    kyc: v.kyc,
    photo,
  };
  if (existing) {
    Object.assign(existing, fields);
    if (aad) existing.aadhaar = "****" + aad.slice(-4);
    return existing;
  }
  const last = db.members.reduce((a, x) => Math.max(a, +(/^MFI(\d+)$/.exec(x.code) ?? [0, 0])[1] || 0), 1100000);
  const rec: Member = {
    id: uid(),
    code: "MFI" + (last + 1),
    active: true,
    groupId: "",
    createdAt: db.businessDate,
    aadhaar: aad ? "****" + aad.slice(-4) : "",
    ...fields,
  };
  db.members.push(rec);
  return rec;
}

/** Flips the active flag. Members with running loans cannot be made inactive. */
export function toggleMemberActive(db: DB, id: string): Member {
  requirePerm(db, "member.manage");
  const m = memberOf(db, id);
  if (!m) throw new Error("Member not found");
  if (m.active && db.loans.some((l) => l.memberId === m.id && l.status === "Active")) throw new Error("Member has active loans – cannot mark inactive");
  m.active = !m.active;
  return m;
}

/** Why a member cannot be deleted, or null when deletion is allowed. */
export function memberDeleteBlocker(db: DB, m: Member): string | null {
  const hasHistory =
    db.loans.some((l) => l.memberId === m.id) ||
    (db.loanReqs ?? []).some((l) => l.memberId === m.id) ||
    ((db.gold?.loans ?? []) as { memberId: string }[]).some((l) => l.memberId === m.id) ||
    (db.savings ?? []).some((s) => s.memberId === m.id) ||
    db.payments.some((x) => x.memberId === m.id);
  if (hasHistory) return "Member has loan / savings history – mark inactive instead";
  if (db.groups.some((g) => g.headId === m.id)) return "Member is the head of a group – change the group head first";
  return null;
}

export function deleteMember(db: DB, id: string) {
  requirePerm(db, "member.manage");
  const m = memberOf(db, id);
  if (!m) throw new Error("Member not found");
  const why = memberDeleteBlocker(db, m);
  if (why) throw new Error(why);
  db.members = db.members.filter((x) => x.id !== id);
  db.groups.forEach((g) => {
    g.memberIds = g.memberIds.filter((i) => i !== id);
  });
}

/** Everything the Customer-360 screen shows, computed from loans and payments. */
export function memberProfile(db: DB, id: string) {
  const t = db.businessDate;
  const loans = db.loans.filter((l) => l.memberId === id);
  const active = loans.filter((l) => l.status === "Active");
  const stats = active.map((l) => loanStats(db, l));
  const outstanding = stats.reduce((a, s) => a + s.out, 0);
  const overdue = stats.reduce((a, s) => a + s.overdue, 0);
  const dpd = Math.max(0, ...stats.map((s) => s.odDays));
  const payments = db.payments.filter((p) => p.memberId === id).sort((a, b) => b.date.localeCompare(a.date));
  const collected = payments.reduce((a, p) => a + p.total, 0);
  const due = loans.flatMap((l) => l.schedule.filter((s) => s.due <= t));
  const onTime = due.filter((s) => instDone(s) && (!s.paidOn || s.paidOn <= s.due)).length;
  const onTimePct = due.length ? Math.round((onTime / due.length) * 100) : 100;
  const totalDue = due.reduce((a, s) => a + s.total, 0);
  const efficiency = totalDue ? Math.round((due.reduce((a, s) => a + s.paidP + s.paidI, 0) / totalDue) * 1000) / 10 : 100;
  const trust = Math.round(onTimePct * 0.6 + (100 - Math.min(100, dpd * 2)) * 0.4);
  const risk = dpd > 30 ? { label: "High Risk", tone: "danger" as const } : dpd > 0 ? { label: "Medium Risk", tone: "warning" as const } : { label: "Low Risk", tone: "success" as const };
  const next = stats.map((s) => s.next).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.due.localeCompare(b.due))[0];
  return {
    loans, active, outstanding, overdue, dpd, payments, collected, onTimePct, efficiency, trust, risk,
    lastPayment: payments[0],
    next: next && { due: next.due, owed: instOwed(next) },
    avgTicket: loans.length ? Math.round(loans.reduce((a, l) => a + l.amount, 0) / loans.length) : 0,
  };
}
