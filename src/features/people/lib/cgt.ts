import type { DB, Group } from "@/lib/types";
import { memberOf, nextSeq } from "@/lib/engine";
import { dshow, isIso, uid } from "@/lib/utils";
import type { CgtAttendance, CgtSession } from "../types";

export const cgtSessions = (db: DB) => (db.cgtSess ?? []) as CgtSession[];

const sessionOf = (db: DB, id: string) => {
  const s = cgtSessions(db).find((x) => x.id === id);
  if (!s) throw new Error("Session not found");
  return s;
};
const groupOf = (db: DB, id: string) => {
  const g = db.groups.find((x) => x.id === id);
  if (!g) throw new Error("Group not found");
  return g;
};

/** Current CGT/GRT position of a group, as a label and badge tone. */
export function cgtStatusOf(db: DB, g: Group): { label: string; tone: "success" | "warning" | "neutral" } {
  const last = cgtSessions(db).filter((x) => x.groupId === g.id).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (g.cgtDone) return { label: "Cleared", tone: "success" };
  if (!last) return { label: "Not scheduled", tone: "neutral" };
  return { label: last.status === "Failed" ? "GRT failed – re-schedule" : last.status === "Cancelled" ? "Not scheduled" : last.status, tone: "warning" };
}

export const attendanceCount = (s: CgtSession) => Object.values(s.att ?? {}).filter((a) => a.at).length;
export const averageScore = (s: CgtSession): number | null => {
  const v = Object.values(s.att ?? {}).filter((a) => a.sc != null);
  return v.length ? Math.round(v.reduce((a, b) => a + (b.sc ?? 0), 0) / v.length) : null;
};

export interface ScheduleInput {
  groupId: string;
  date: string;
  trainer: string;
  venue: string;
  notes: string;
}
export function scheduleSession(db: DB, i: ScheduleInput): CgtSession {
  const g = groupOf(db, i.groupId);
  if (!isIso(i.date)) throw new Error("Pick the scheduled date");
  if (i.date < db.businessDate) throw new Error("Schedule date cannot be in the past");
  if (cgtSessions(db).some((x) => x.groupId === g.id && (x.status === "Scheduled" || x.status === "Conducted"))) throw new Error("This group already has an open CGT/GRT session");
  if (g.cgtDone) throw new Error("This group has already passed GRT");
  if (g.memberIds.length < 2) throw new Error("Add members to the group before scheduling");
  const s: CgtSession = { id: uid(), no: "CGT-" + nextSeq(db, "cgt", 3), groupId: g.id, date: i.date, trainer: i.trainer, venue: i.venue, notes: i.notes, status: "Scheduled", att: {} };
  (db.cgtSess ??= []).push(s);
  return s;
}

export function cancelSession(db: DB, id: string) {
  sessionOf(db, id).status = "Cancelled";
}

export function saveAttendance(db: DB, id: string, att: Record<string, CgtAttendance>, trainerNotes: string) {
  const s = sessionOf(db, id);
  if (Object.values(att).some((a) => a.sc != null && (a.sc < 0 || a.sc > 100))) throw new Error("Score must be between 0 and 100");
  if (!Object.values(att).some((a) => a.at)) throw new Error("Mark at least one member as attended");
  if (s.date > db.businessDate) throw new Error(`This session is scheduled for ${dshow(s.date)} – it can only be conducted on or after that date`);
  s.att = att;
  s.trainerNotes = trainerNotes;
  s.status = "Conducted";
  s.conductedOn = db.businessDate;
}

export interface GrtInput {
  result: "PASS" | "FAIL";
  date: string;
  by: string;
  pn: string;
  rm: string;
}
/** Records the Group Recognition Test. A pass clears the group (cgtDone) for loans. Returns the new status. */
export function recordGrt(db: DB, id: string, i: GrtInput): "Passed" | "Failed" {
  const s = sessionOf(db, id);
  const g = groupOf(db, s.groupId);
  if (s.status === "Passed" || s.status === "Failed") throw new Error("GRT result is already recorded");
  const att = attendanceCount(s);
  if (!att) throw new Error("No member attended the CGT – cannot record GRT");
  if (i.result === "PASS" && att < Object.keys(s.att).length / 2) throw new Error("GRT cannot pass: fewer than half the members attended the CGT");
  s.grt = { ...i };
  s.status = i.result === "PASS" ? "Passed" : "Failed";
  g.cgtDone = i.result === "PASS";
  return s.status;
}

export const sessionMembers = (db: DB, g: Group) => g.memberIds.map((id) => memberOf(db, id)).filter((m): m is NonNullable<typeof m> => !!m);
