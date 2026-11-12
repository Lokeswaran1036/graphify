/* Branch limit: a signed-in user who is not an Admin sees only the records of their own branch.
   The limit is applied to what screens read (see useData); changes are still made on the full data. */
import type { DB } from "../types";

const cache = new WeakMap<DB, DB>();

/** The branch this user is limited to, or "" when they see every branch. */
export function scopeBranch(db: DB): string {
  if (db.user.role === "Admin" || db.policy.branchScope === false) return "";
  return db.staff.find((s) => s.name === db.user.name)?.branchId ?? "";
}

type Row = { branchId?: string };
const mine = (b: string) => (r: Row) => !r.branchId || r.branchId === b;

export function scopedView(db: DB): DB {
  const b = scopeBranch(db);
  if (!b) return db;
  const hit = cache.get(db);
  if (hit && hit.user === db.user) return hit;

  const accounts = db.accounts.filter(mine(b));
  const accIds = new Set(accounts.map((a) => a.id));
  const loans = db.loans.filter(mine(b));
  const loanReqs = ((db.loanReqs ?? []) as Row[]).filter(mine(b));
  const loanIds = new Set([...loans, ...(loanReqs as { id: string }[])].map((l) => (l as { id: string }).id));
  const members = db.members.filter(mine(b));
  const out: DB = {
    ...db,
    accounts,
    txns: db.txns.filter((t) => accIds.has(t.accountId)),
    vouchers: db.vouchers.filter((v) => accIds.has(v.accountId)),
    members,
    groups: db.groups.filter(mine(b)),
    loans,
    loanReqs: loanReqs as DB["loanReqs"],
    payments: db.payments.filter((p) => loanIds.has(p.loanId)),
  };
  if (db.deposits) out.deposits = db.deposits.filter(mine(b));
  if (db.mandates) out.mandates = db.mandates.filter((m) => loanIds.has(m.loanId));
  if (db.presentations) out.presentations = db.presentations.filter((p) => loanIds.has(p.loanId));
  const g = db.gold as { loans?: (Row & { id: string })[]; payments?: { loanId: string }[]; notices?: { loanId: string }[] } | undefined;
  if (g?.loans) {
    const gl = g.loans.filter(mine(b));
    const ids = new Set(gl.map((l) => l.id));
    out.gold = { ...g, loans: gl, payments: (g.payments ?? []).filter((p) => ids.has(p.loanId)), notices: (g.notices ?? []).filter((n) => ids.has(n.loanId)) };
  }
  cache.set(db, out);
  return out;
}
