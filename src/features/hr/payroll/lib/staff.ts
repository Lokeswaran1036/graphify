import type { DB, Staff } from "@/lib/types";
import { FieldError } from "@/lib/domain/form-errors";
import { isIso, num, uid } from "@/lib/utils";

export interface StaffInput {
  name: string;
  designation: string;
  role: string;
  branchId: string;
  ctc: string;
  address: string;
  joined: string;
  email: string;
  active: boolean;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function saveStaff(db: DB, i: StaffInput, editId?: string) {
  const name = i.name.trim();
  const ctc = num(i.ctc);
  if (name.length < 2 || name.length > 60) throw new FieldError("name", "Name must be 2 to 60 characters");
  if (db.staff.some((x) => x.id !== editId && x.name.toLowerCase() === name.toLowerCase())) throw new FieldError("name", "Another staff member already has this name");
  if (!(ctc >= 0) || ctc > 10000000 || (i.ctc.trim() !== "" && !isFinite(Number(i.ctc)))) throw new FieldError("ctc", "CTC must be between 0 and 1,00,00,000");
  if (!db.branches.some((b) => b.id === i.branchId)) throw new FieldError("branchId", "Select a branch");
  if (!i.designation) throw new FieldError("designation", "Select designation and role");
  if (!i.role) throw new FieldError("role", "Select designation and role");
  if (i.joined && !isIso(i.joined)) throw new FieldError("joined", "Enter a valid joining date");
  if (i.email.trim() && !EMAIL.test(i.email.trim())) throw new FieldError("email", "Enter a valid email address");
  const fields = { name, designation: i.designation, role: i.role, branchId: i.branchId, ctc, active: i.active, address: i.address.trim(), joined: i.joined, email: i.email.trim() };
  if (editId) {
    const s = db.staff.find((x) => x.id === editId);
    if (!s) throw new Error("Staff member not found");
    if (s.name === db.user.name && s.name !== name) db.user.name = name;
    Object.assign(s, fields);
  } else db.staff.push({ id: uid(), ...fields } satisfies Staff);
}

const REFS: [string, string][] = [["loans", "agentId"], ["groups", "agentId"], ["salary", "staffId"], ["leaves", "staffId"], ["docs", "staffId"], ["transfers", "staffId"]];

/** Why a staff member cannot be deleted, or "" when deletion is allowed. */
export function staffDeleteBlock(db: DB, s: Staff): string {
  if (s.name === db.user.name) return "You cannot delete the signed-in user";
  const store = db as unknown as Record<string, Record<string, unknown>[] | undefined>;
  const used = REFS.find(([k, f]) => (store[k] ?? []).some((x) => x[f] === s.id));
  return used ? `${s.name} is referenced by existing ${used[0]} - mark inactive instead of deleting` : "";
}

export function deleteStaff(db: DB, id: string) {
  const s = db.staff.find((x) => x.id === id);
  if (!s) throw new Error("Staff member not found");
  const why = staffDeleteBlock(db, s);
  if (why) throw new Error(why);
  db.staff = db.staff.filter((x) => x.id !== id);
}
