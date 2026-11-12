import type { DB, Group, Loan } from "@/lib/types";
import { activeLoans } from "@/lib/engine";
import { uid } from "@/lib/utils";
import type { CoverageRow, Handover } from "./types";

export interface GoldLoan {
  agentId: string;
  status?: string;
  [extra: string]: unknown;
}

export interface HandoverOptions {
  groups: boolean;
  loans: boolean;
  gold: boolean;
  targets: boolean;
  deactivate: boolean;
}

export interface HandoverSets {
  groups: Group[];
  loans: Loan[];
  gold: GoldLoan[];
  targets: string[];
}

export interface HandoverRequest {
  from: string;
  to: string;
  date: string;
  notes: string;
  mode: "Bulk" | "Selective";
  options: HandoverOptions;
  /** Selective mode: the ticked group and loan ids. */
  pickGroups: string[];
  pickLoans: string[];
}

/** Everything the leaving staff member currently owns. */
export function handoverSets(db: DB, from: string): HandoverSets {
  const gold = ((db.gold as { loans?: GoldLoan[] } | undefined)?.loans ?? []).filter((l) => l.agentId === from && /active/i.test(l.status || "active"));
  const thisMonth = db.businessDate.slice(0, 7);
  return {
    groups: db.groups.filter((g) => g.agentId === from && g.status === "Active"),
    loans: activeLoans(db).filter((l) => l.agentId === from),
    gold,
    targets: Object.keys(db.targets ?? {}).filter((k) => k.startsWith(from + "|") && k.slice(-7) >= thisMonth),
  };
}

/** The records a request would move, honouring the option ticks and (in selective mode) the picked ids. */
export function handoverPick(db: DB, r: HandoverRequest): HandoverSets {
  const s = handoverSets(db, r.from);
  let groups = r.options.groups ? s.groups : [];
  let loans = r.options.loans ? s.loans : [];
  if (r.mode === "Selective") {
    groups = groups.filter((g) => r.pickGroups.includes(g.id));
    loans = loans.filter((l) => r.pickLoans.includes(l.id));
  }
  return { groups, loans, gold: r.options.gold ? s.gold : [], targets: r.options.targets ? s.targets : [] };
}

/** Validates the two staff of a handover (shared by preview and execute). */
export function handoverCheck(db: DB, from: string, to: string) {
  if (!from || !to) throw new Error("Select both staff members");
  if (from === to) throw new Error("From and To staff must be different");
  const target = db.staff.find((x) => x.id === to);
  if (!target) throw new Error("Select both staff members");
  return target;
}

export function handoverCount(k: HandoverSets) {
  return k.groups.length + k.loans.length + k.gold.length + k.targets.length;
}

export function executeHandover(db: DB, r: HandoverRequest) {
  const to = handoverCheck(db, r.from, r.to);
  if (!to.active) throw new Error("The receiving staff must be active");
  const k = handoverPick(db, r);
  if (!handoverCount(k) && !r.options.deactivate) throw new Error("Nothing to hand over");
  // k holds the draft objects themselves, so assigning here updates the database
  [...k.groups, ...k.loans, ...k.gold].forEach((x) => (x.agentId = to.id));
  const T = (db.targets ??= {});
  for (const key of k.targets) {
    const nk = to.id + "|" + key.split("|")[1];
    T[nk] = (T[nk] || 0) + T[key];
    delete T[key];
  }
  if (r.options.deactivate) {
    const f = db.staff.find((x) => x.id === r.from);
    if (f) f.active = false;
  }
  const h: Handover = {
    id: uid(), date: r.date, from: r.from, to: to.id, mode: r.mode, notes: r.notes,
    sum: `${k.groups.length} groups, ${k.loans.length} loans, ${k.gold.length} gold, ${k.targets.length} targets`,
  };
  (db.handovers ??= []).push(h);
  return h;
}

/* ------------------------------------------------------------------ daily coverage */
export const coverageOn = (db: DB, date: string) => ((db.coverage ?? []) as CoverageRow[]).filter((x) => x.date === date);

export function addCoverage(db: DB, date: string, absent: string, cover: string, reason: string) {
  const cv = (db.coverage ??= []) as CoverageRow[];
  if (!absent) throw new Error("Select the absent staff");
  if (!cover) throw new Error("Select the covering staff");
  if (absent === cover) throw new Error("Absent and covering staff must differ");
  if (cv.some((x) => x.date === date && x.absent === absent)) throw new Error("Coverage already recorded for this staff and date");
  if (cv.some((x) => x.date === date && x.absent === cover)) throw new Error("The covering staff is marked absent on this date");
  cv.push({ id: uid(), date, absent, cover, reason });
}

export function removeCoverage(db: DB, id: string) {
  db.coverage = ((db.coverage ?? []) as CoverageRow[]).filter((x) => x.id !== id);
}
