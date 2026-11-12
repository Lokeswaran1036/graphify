/* Collection batches: every saved collection run is recorded per agent so Field Collections can list, audit and reprint it. */
import type { CollectionBatch, DB } from "../types";
import { nextSeq } from "../engine";
import { uid } from "../utils";

export interface BatchLine {
  agentId: string;
  groupId: string;
  branchId: string;
  payId: string;
  /** Amount that was due on this loan when the entry was made. */
  expected: number;
}

export const batchesOf = (db: DB): CollectionBatch[] => db.collBatches ?? [];

/** Records one batch per collecting agent for the payments just saved. Call inside the same `update` as the payments. */
export function recordBatches(d: DB, kind: CollectionBatch["kind"], date: string, lines: BatchLine[]): CollectionBatch[] {
  const byAgent = new Map<string, BatchLine[]>();
  lines.forEach((l) => byAgent.set(l.agentId, [...(byAgent.get(l.agentId) ?? []), l]));
  const made: CollectionBatch[] = [];
  for (const [agentId, ls] of byAgent) {
    const pays = d.payments.filter((p) => ls.some((l) => l.payId === p.id));
    const seq = nextSeq(d, "collbatch", 4);
    const batch: CollectionBatch = {
      id: uid(),
      no: `${kind === "Regular" ? "REG" : "OVD"}${date.slice(2, 4)}${date.slice(5, 7)}${seq}`,
      kind,
      date,
      agentId,
      branchId: ls[0].branchId,
      groupIds: [...new Set(ls.map((l) => l.groupId).filter(Boolean))],
      expected: ls.reduce((a, l) => a + l.expected, 0),
      collected: pays.reduce((a, p) => a + p.total, 0),
      entries: pays.length,
      payIds: pays.map((p) => p.id),
      by: d.user.name,
      at: new Date().toISOString(),
      status: "Submitted",
    };
    (d.collBatches ??= []).push(batch);
    made.push(batch);
  }
  return made;
}
