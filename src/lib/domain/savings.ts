/* Group savings and group-loan helpers shared by the people, loans and collection modules.
   Ported from the legacy group banking code. Mutating helpers must be called with a draft (inside store.update). */
import type { DB, Group, Loan } from "../types";
import { loanStats, recordPayment } from "../engine";
import { money } from "../utils";

export interface SavingsEntry {
  id: string;
  groupId: string;
  memberId: string;
  date: string;
  amount: number;
  type: "Deposit" | "Withdrawal";
  note?: string;
}

/** Loans issued through a group, excluding voided ones. */
export const groupLoans = (db: DB, g: Pick<Group, "id">): Loan[] => db.loans.filter((l) => l.groupId === g.id && l.status !== "Voided");

/** Savings balance of a member, optionally limited to one group. */
export function savBal(db: DB, memberId: string, groupId?: string): number {
  return ((db.savings ?? []) as SavingsEntry[])
    .filter((s) => s.memberId === memberId && (!groupId || s.groupId === groupId))
    .reduce((a, s) => a + (s.type === "Deposit" ? s.amount : -s.amount), 0);
}

/** Combined savings of all members of a group. */
export const groupSavingsTotal = (db: DB, g: Group): number => g.memberIds.reduce((a, id) => a + savBal(db, id, g.id), 0);

export const roleOf = (g: Pick<Group, "headId" | "roles">, memberId: string): string =>
  memberId === g.headId ? "President" : (g.roles ?? {})[memberId] || "Member";

/** Principal outstanding on the member's active loans in this group. */
export const memberGroupOutstanding = (db: DB, g: Group, memberId: string): number =>
  groupLoans(db, g)
    .filter((l) => l.memberId === memberId && l.status === "Active")
    .reduce((a, l) => a + loanStats(db, l).out, 0);

/** Instalments due up to `date` on the member's active group loans. */
export const memberDue = (db: DB, g: Group, memberId: string, date: string): number =>
  groupLoans(db, g)
    .filter((l) => l.memberId === memberId && l.status === "Active")
    .reduce((a, l) => a + loanStats(db, l, date).dueUpTo(date), 0);

/** Total still payable (principal + interest) on the member's active group loans disbursed on or before `date`. */
export const memberPayable = (db: DB, g: Group, memberId: string, date: string): number =>
  groupLoans(db, g)
    .filter((l) => l.memberId === memberId && l.status === "Active" && (!l.disbDate || l.disbDate <= date))
    .reduce((a, l) => {
      const s = loanStats(db, l);
      return a + s.out + s.outInt;
    }, 0);

/** Collects `amount` from a member against their group loans, most overdue first. Returns the amount actually posted. */
export function collectForMember(db: DB, g: Group, memberId: string, amount: number, accountId: string, date: string): number {
  let left = money(amount);
  let got = 0;
  const loans = groupLoans(db, g)
    .filter((l) => l.memberId === memberId && l.status === "Active" && (!l.disbDate || l.disbDate <= date))
    .sort((a, b) => loanStats(db, b, date).odDays - loanStats(db, a, date).odDays);
  for (const l of loans) {
    if (left <= 0) break;
    const s = loanStats(db, l);
    const pay = Math.min(left, s.out + s.outInt);
    if (pay <= 0) continue;
    const p = recordPayment(db, l, { amount: pay, accountId, date, type: "EMI" });
    left -= pay;
    got += p.total;
  }
  return got;
}
