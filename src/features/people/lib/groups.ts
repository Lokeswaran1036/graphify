import type { DB, Group, GroupMeeting, Member } from "@/lib/types";
import { accountOf, acctBal, addTxn, memberName, memberOf } from "@/lib/engine";
import { addDays, inr, isIso, num, uid } from "@/lib/utils";
import { collectForMember, memberGroupOutstanding, memberPayable, savBal, type SavingsEntry } from "@/lib/domain/savings";

export const GROUP_ROLES = ["Member", "Treasurer", "Secretary"] as const;
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface GroupValues {
  name: string;
  type: string;
  branchId: string;
  agentId: string;
  formed: string;
  status: string;
  cgtDone: boolean;
  headId: string;
  memberIds: string[];
  meetingFreq: string;
  meetingDay: string;
  meetingTime: string;
  venue: string;
}
export type GroupErrors = Partial<Record<keyof GroupValues, string>>;

export const groupToValues = (db: DB, g?: Group): GroupValues => ({
  name: g?.name ?? "",
  type: g?.type ?? "JLG",
  branchId: g?.branchId ?? "",
  agentId: g?.agentId ?? "",
  formed: g?.formed ?? db.businessDate,
  status: g?.status ?? "Active",
  cgtDone: !!g?.cgtDone,
  headId: g?.headId ?? "",
  memberIds: g ? [...g.memberIds] : [],
  meetingFreq: g?.meetingFreq ?? "Weekly",
  meetingDay: g?.meetingDay ?? "",
  meetingTime: g?.meetingTime ?? "",
  venue: g?.venue ?? "",
});

/** Active members who are free, or already belong to this group. */
export const eligibleMembers = (db: DB, groupId?: string): Member[] => db.members.filter((m) => m.active && (!m.groupId || m.groupId === groupId));

export function validateGroup(db: DB, v: GroupValues, existingId?: string): GroupErrors {
  const e: GroupErrors = {};
  const name = v.name.trim();
  const day = v.meetingDay.trim();
  if (name.length < 2 || name.length > 80) e.name = "Group name must be 2 to 80 characters";
  else if (db.groups.some((x) => x.id !== existingId && x.branchId === v.branchId && x.name.toLowerCase() === name.toLowerCase())) e.name = "A group with this name already exists in this branch";
  if (!db.branches.some((b) => b.id === v.branchId)) e.branchId = "Select a branch";
  if (!v.headId || !memberOf(db, v.headId)) e.headId = "Select the group head";
  if (!v.formed || !isIso(v.formed) || v.formed < "1990-01-01" || v.formed > addDays(db.businessDate, 366)) e.formed = "Enter a valid formation date";
  if (day && !/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/i.test(day) && !(/^\d{1,2}$/.test(day) && +day >= 1 && +day <= 31)) e.meetingDay = "Meeting day must be a weekday name (e.g. Monday) or a date 1-31";
  return e;
}

const groupOf = (db: DB, id: string) => {
  const g = db.groups.find((x) => x.id === id);
  if (!g) throw new Error("Group not found");
  return g;
};

/** Creates or updates a group (call inside store.update after validateGroup). The head is always a member. */
export function saveGroup(db: DB, v: GroupValues, existingId?: string): Group {
  const existing = existingId ? groupOf(db, existingId) : undefined;
  const ids = new Set([...v.memberIds, v.headId]);
  if (existing) {
    existing.memberIds.forEach((i) => {
      if (ids.has(i)) return;
      const m = memberOf(db, i);
      if (m) m.groupId = "";
      if (existing.roles) delete existing.roles[i];
    });
  }
  const last = db.groups.reduce((a, x) => Math.max(a, +String(x.code).split("-").pop()! || 0), 0);
  const rec: Group = existing ?? {
    id: uid(),
    code: `SHG-H0001-${String(last + 1).padStart(3, "0")}`,
    name: "", type: "", branchId: "", agentId: "", formed: "", meetingFreq: "", meetingDay: "", meetingTime: "", venue: "", headId: "", memberIds: [], status: "Active",
  };
  Object.assign(rec, {
    name: v.name.trim(), type: v.type, branchId: v.branchId, agentId: v.agentId, formed: v.formed, status: v.status, cgtDone: v.cgtDone,
    headId: v.headId, memberIds: [...ids], meetingFreq: v.meetingFreq, meetingDay: v.meetingDay.trim(), meetingTime: v.meetingTime, venue: v.venue,
  });
  if (!existing) db.groups.push(rec);
  rec.memberIds.forEach((i) => {
    const m = memberOf(db, i);
    if (m) m.groupId = rec.id;
  });
  return rec;
}

export function groupDeleteBlocker(db: DB, g: Group): string | null {
  const used =
    db.loans.some((l) => l.groupId === g.id) ||
    (db.loanReqs ?? []).some((l) => l.groupId === g.id) ||
    (db.savings ?? []).some((s) => s.groupId === g.id) ||
    (db.cgtSess ?? []).some((s) => s.groupId === g.id);
  return used ? "Group has loans / savings / CGT history – set status Inactive instead" : null;
}

export function deleteGroup(db: DB, id: string) {
  const g = groupOf(db, id);
  const why = groupDeleteBlocker(db, g);
  if (why) throw new Error(why);
  db.members.forEach((m) => {
    if (m.groupId === g.id) m.groupId = "";
  });
  db.groups = db.groups.filter((x) => x.id !== id);
}

export interface ScheduleValues {
  meetingFreq: string;
  meetingDay: string;
  meetingTime: string;
  venue: string;
}
export function saveMeetingSchedule(db: DB, id: string, v: ScheduleValues) {
  Object.assign(groupOf(db, id), v);
}

export function addMemberToGroup(db: DB, groupId: string, memberId: string, role: string) {
  const g = groupOf(db, groupId);
  const m = memberOf(db, memberId);
  if (!m) throw new Error("Select a member");
  if (m.groupId && m.groupId !== g.id) throw new Error("This member already belongs to another group");
  if (!(GROUP_ROLES as readonly string[]).includes(role)) throw new Error("Select a valid role");
  if (g.memberIds.includes(m.id)) throw new Error("Already a member");
  g.memberIds.push(m.id);
  m.groupId = g.id;
  (g.roles ??= {})[m.id] = role;
}

/** Why a member cannot leave the group, or null when removal is allowed. */
export function memberRemoveBlocker(db: DB, g: Group, memberId: string): string | null {
  if (memberId === g.headId) return "Group head cannot be removed – change the head via Edit first";
  if (memberGroupOutstanding(db, g, memberId) > 0) return "Member has an active loan in this group";
  const bal = savBal(db, memberId, g.id);
  return bal > 0 ? `Member has ${inr(bal)} savings – withdraw them first (Passbook)` : null;
}

export function removeMemberFromGroup(db: DB, groupId: string, memberId: string) {
  const g = groupOf(db, groupId);
  const m = memberOf(db, memberId);
  if (!m) throw new Error("Member not found");
  const why = memberRemoveBlocker(db, g, m.id);
  if (why) throw new Error(why);
  g.memberIds = g.memberIds.filter((x) => x !== m.id);
  m.groupId = "";
  if (g.roles) delete g.roles[m.id];
}

/** Moves a member to another group. Returns a confirmation message. */
export function transferMember(db: DB, fromId: string, memberId: string, toId: string): string {
  const g = groupOf(db, fromId);
  const to = db.groups.find((x) => x.id === toId);
  const m = memberOf(db, memberId);
  if (!m || !to) throw new Error("Select the member and the destination group");
  if (memberGroupOutstanding(db, g, m.id) > 0) throw new Error("Member has an active loan in this group");
  if (savBal(db, m.id, g.id) > 0) throw new Error("Withdraw savings from the passbook first");
  g.memberIds = g.memberIds.filter((x) => x !== m.id);
  if (g.roles) delete g.roles[m.id];
  to.memberIds.push(m.id);
  m.groupId = to.id;
  return `${m.name} moved to ${to.name}`;
}

/** Sets the KYC flag of members; Verified requires an Aadhaar or PAN on file. */
export function setKycStatus(db: DB, verified: Record<string, boolean>) {
  const bad = Object.keys(verified).filter((id) => verified[id] && !memberOf(db, id)?.aadhaar && !memberOf(db, id)?.pan);
  if (bad.length) throw new Error("No Aadhaar/PAN on file for: " + bad.map((id) => memberName(db, id)).join(", "));
  Object.entries(verified).forEach(([id, ok]) => {
    const m = memberOf(db, id);
    if (m) m.kyc = ok ? "Verified" : "Pending";
  });
}

export interface SavingsPosting {
  type: string;
  amount: number;
  accountId: string;
  note: string;
}
export function postSavings(db: DB, groupId: string, memberId: string, p: SavingsPosting) {
  const g = groupOf(db, groupId);
  const m = memberOf(db, memberId);
  if (!m) throw new Error("Member not found");
  const amount = Math.round(p.amount * 100) / 100;
  if (!(amount > 0)) throw new Error("Enter an amount");
  if (amount > 1e8) throw new Error("Amount is too large");
  if (p.type !== "Deposit" && p.type !== "Withdrawal") throw new Error("Select the entry type");
  if (!p.accountId || !accountOf(db, p.accountId)) throw new Error("Select an account");
  if (p.note.length > 200) throw new Error("Note is too long");
  if (p.type === "Withdrawal") {
    if (amount > savBal(db, m.id, g.id)) throw new Error("Withdrawal exceeds savings balance");
    if (acctBal(db, p.accountId) < amount) throw new Error("Insufficient balance in account");
  }
  const entry: SavingsEntry = { id: uid(), groupId: g.id, memberId: m.id, date: db.businessDate, amount, type: p.type, note: p.note };
  (db.savings ??= []).push(entry);
  addTxn(db, { accountId: p.accountId, dir: p.type === "Deposit" ? "in" : "out", amount, type: "Member Savings", ref: "SAV", narration: `${p.type} · ${m.name} · ${g.name}` });
}

export interface MeetingRowInput {
  memberId: string;
  present: boolean;
  emi: string;
  savings: string;
}
export interface MeetingInput {
  date: string;
  status: string;
  accountId: string;
  notes: string;
  rows: MeetingRowInput[];
}

/** Records a group meeting: collects EMIs through the loan engine and posts savings deposits. All or nothing. */
export function recordMeeting(db: DB, groupId: string, input: MeetingInput): { emi: number; savings: number } {
  const g = groupOf(db, groupId);
  const { date, status, accountId } = input;
  if (!date) throw new Error("Pick a date");
  if (!isIso(date) || date > db.businessDate || date < "2000-01-01") throw new Error("Meeting date cannot be in the future");
  if (input.rows.some((r) => [r.emi, r.savings].some((x) => x.trim() !== "" && (!isFinite(Number(x)) || Number(x) < 0 || Number(x) > 1e8))))
    throw new Error("EMI and savings amounts must be between 0 and 10,00,00,000");
  if (input.notes.length > 300) throw new Error("Notes are too long");
  if (accountId && !accountOf(db, accountId)) throw new Error("Select a valid account");
  const meetings = (g.meetings ??= []);
  if (meetings.some((x) => x.date === date && x.status === "Held")) throw new Error("A meeting is already recorded for this date");
  const rows = input.rows.map((r) => ({ id: r.memberId, present: r.present, emi: num(r.emi), sv: num(r.savings) }));
  const held = status === "Held";
  const over = held ? rows.find((r) => r.present && r.emi > memberPayable(db, g, r.id, date) + 0.5) : undefined;
  if (over) throw new Error(`${memberName(db, over.id)}: EMI amount exceeds what is payable on this member's group loans (${inr(memberPayable(db, g, over.id, date))})`);
  const cash = held ? rows.reduce((a, r) => a + (r.present ? r.emi + r.sv : 0), 0) : 0;
  if (cash > 0 && !accountId) throw new Error("Select an account to receive the money");
  let emi = 0;
  let savings = 0;
  if (held) {
    for (const r of rows) {
      if (!r.present) continue;
      if (r.emi > 0) emi += collectForMember(db, g, r.id, r.emi, accountId, date);
      if (r.sv > 0) {
        const entry: SavingsEntry = { id: uid(), groupId: g.id, memberId: r.id, date, amount: r.sv, type: "Deposit", note: "Group meeting" };
        (db.savings ??= []).push(entry);
        addTxn(db, { date, accountId, dir: "in", amount: r.sv, type: "Member Savings", ref: "SAV", narration: "Meeting savings · " + memberName(db, r.id) });
        savings += r.sv;
      }
    }
  }
  const rec: GroupMeeting = { id: uid(), date, status, present: held ? rows.filter((r) => r.present).length : 0, total: rows.length, savings, emi, notes: input.notes };
  meetings.push(rec);
  return { emi, savings };
}
