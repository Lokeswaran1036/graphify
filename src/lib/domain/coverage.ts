import type { DB } from "@/lib/types";

/** The staff member who handles an agent's work on a date: the covering staff when the agent is recorded absent, else the agent. */
export function effAgent(db: DB, agentId: string, date: string): string {
  const c = db.coverage?.find((x) => x.date === date && x.absent === agentId);
  return c ? c.cover : agentId;
}
