import type { DB } from "@/lib/types";
import type { Option } from "@/components/ui/form";
import { inr2 } from "@/lib/utils";
import { acctBal, FREQ } from "@/lib/engine";
import type { Frequency } from "@/lib/types";

export const branchOptions = (db: DB): Option[] => db.branches.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }));
export const staffOptions = (db: DB): Option[] => db.staff.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }));
export const groupOptions = (db: DB, activeOnly = false): Option[] =>
  db.groups.filter((g) => !activeOnly || g.status === "Active").map((g) => ({ value: g.id, label: g.name }));
export const memberOptions = (db: DB, query = "", keep = ""): Option[] => {
  const q = query.trim().toLowerCase();
  return db.members
    .filter((m) => m.id === keep || (m.active && (!q || `${m.name} ${m.mobile} ${m.code}`.toLowerCase().includes(q))))
    .map((m) => ({ value: m.id, label: `${m.name} · ${m.mobile || m.code}` }));
};
/** Active cash / bank accounts, optionally limited to some kinds, with the current balance. */
export const accountOptions = (db: DB, kinds?: string[], withBalance = false): Option[] =>
  db.accounts
    .filter((a) => a.active && (!kinds || kinds.includes(a.kind)))
    .map((a) => ({ value: a.id, label: `${a.name} (${a.kind})${withBalance ? ` — ${inr2(acctBal(db, a.id))}` : ""}` }));

export const rateLabel = (rate: unknown, freq: Frequency) => `${(Number(rate) / FREQ[freq].n).toFixed(2)}% per ${FREQ[freq].label}`;
