/* Chit funds: n subscribers each pay a monthly instalment for n months; every month one subscriber takes the pot.
   Month k is auctioned: the winner accepts a discount (bid) off the chit value, takes the rest as the prize, and the
   discount less the foreman's commission is shared among all subscribers as a dividend that lowers that month's instalment. */
import { requirePerm } from "../permissions";
import type { Chit, DB } from "../types";
import { accountOf, addTxn, memberName, nextSeq } from "../engine";
import { addMonths } from "./deposits";
import { money, num, uid } from "../utils";

export const chitsOf = (db: DB): Chit[] => db.chits ?? [];
export const MAX_DISCOUNT_PCT = 30;

export const grossInstalment = (c: Chit) => money(c.value / c.size);
export const auctionOf = (c: Chit, month: number) => c.auctions.find((a) => a.month === month);
/** What each subscriber pays for `month`; only known once that month has been auctioned. */
export const payable = (c: Chit, month: number) => {
  const a = auctionOf(c, month);
  return a ? Math.max(0, money(grossInstalment(c) - a.dividend)) : null;
};
export const paidFor = (c: Chit, memberId: string, month: number) => c.collections.some((x) => x.memberId === memberId && x.month === month);
export const monthDate = (c: Chit, month: number) => addMonths(c.startDate, month - 1);
export const hasWon = (c: Chit, memberId: string) => c.auctions.some((a) => a.winnerId === memberId);
/** Months of a subscriber that are auctioned but unpaid. */
export const unpaidMonths = (c: Chit, memberId: string) => c.auctions.filter((a) => !paidFor(c, memberId, a.month)).map((a) => a.month);
export const nextMonth = (c: Chit) => c.auctions.length + 1;

export interface ChitInput { name: string; value: number; size: number; commissionPct: number; startDate: string }

export function createChit(d: DB, i: ChitInput): Chit {
  requirePerm(d, "finance.post");
  const name = i.name.trim();
  if (name.length < 2 || name.length > 40) throw new Error("Chit name must be 2 to 40 characters");
  const value = money(num(i.value));
  if (!(value >= 1000 && value <= 1e8)) throw new Error("Chit value must be between 1,000 and 10,00,00,000");
  const size = Math.round(num(i.size));
  if (!(size >= 5 && size <= 60)) throw new Error("A chit needs 5 to 60 subscribers (one per month)");
  const com = num(i.commissionPct);
  if (!(com >= 0 && com <= 10)) throw new Error("Commission must be between 0 and 10%");
  if (!i.startDate) throw new Error("Enter the first month's date");
  if (value % size !== 0) throw new Error(`The chit value must divide evenly by the ${size} subscribers (each pays ${value / size} a month)`);
  const c: Chit = { id: uid(), no: `CF-${i.startDate.slice(0, 4)}-${nextSeq(d, "chit")}`, name, value, size, commissionPct: com, startDate: i.startDate, status: "Active", subscribers: [], auctions: [], collections: [], createdBy: d.user.name };
  (d.chits ??= []).push(c);
  return c;
}

const find = (d: DB, id: string) => {
  const c = (d.chits ?? []).find((x) => x.id === id);
  if (!c) throw new Error("Chit not found");
  return c;
};

export function addSubscriber(d: DB, chitId: string, memberId: string) {
  requirePerm(d, "finance.post");
  const c = find(d, chitId);
  if (c.auctions.length) throw new Error("Subscribers cannot change once the first auction is held");
  const m = d.members.find((x) => x.id === memberId);
  if (!m || !m.active) throw new Error("Select an active member");
  if (c.subscribers.includes(memberId)) throw new Error("Already a subscriber");
  if (c.subscribers.length >= c.size) throw new Error(`All ${c.size} places are taken`);
  c.subscribers.push(memberId);
}
export function removeSubscriber(d: DB, chitId: string, memberId: string) {
  requirePerm(d, "finance.post");
  const c = find(d, chitId);
  if (c.auctions.length) throw new Error("Subscribers cannot change once the first auction is held");
  c.subscribers = c.subscribers.filter((x) => x !== memberId);
}

export interface AuctionInput { winnerId: string; bid: number; date: string }

export function conductAuction(d: DB, chitId: string, i: AuctionInput) {
  requirePerm(d, "finance.post");
  const c = find(d, chitId);
  if (c.status !== "Active") throw new Error("This chit is closed");
  if (c.subscribers.length !== c.size) throw new Error(`Add all ${c.size} subscribers before the first auction (${c.subscribers.length} so far)`);
  const month = nextMonth(c);
  if (month > c.size) throw new Error("All months are already auctioned");
  if (!c.subscribers.includes(i.winnerId)) throw new Error("The winner must be a subscriber");
  if (hasWon(c, i.winnerId)) throw new Error(`${memberName(d, i.winnerId)} has already taken the pot`);
  const behind = unpaidMonths(c, i.winnerId);
  if (behind.length) throw new Error(`${memberName(d, i.winnerId)} has unpaid instalments (month ${behind.join(", ")}): they cannot take the pot until paid`);
  if (!i.date) throw new Error("Enter the auction date");
  if (i.date > d.businessDate) throw new Error("The auction date cannot be after the business date");
  const last = month === c.size;
  const bid = last ? 0 : money(num(i.bid));
  if (!(bid >= 0)) throw new Error("The discount cannot be negative");
  if (bid > money((c.value * MAX_DISCOUNT_PCT) / 100)) throw new Error(`The discount cannot be more than ${MAX_DISCOUNT_PCT}% of the chit value`);
  const commission = money((c.value * c.commissionPct) / 100);
  if (bid > 0 && bid < commission) throw new Error(`A discount must at least cover the foreman commission (${commission})`);
  const dividend = bid > 0 ? money((bid - commission) / c.size) : 0;
  c.auctions.push({ month, date: i.date, winnerId: i.winnerId, bid, prize: money(c.value - bid), commission: bid > 0 ? commission : 0, dividend, prizePaid: false });
}

/** A chit is finished when every month is auctioned, every prize paid and every instalment collected. */
function closeIfDone(c: Chit) {
  if (c.auctions.length === c.size && c.auctions.every((a) => a.prizePaid) && c.subscribers.every((m) => c.auctions.every((a) => paidFor(c, m, a.month)))) c.status = "Closed";
}

export function collectInstalment(d: DB, chitId: string, memberId: string, month: number, accountId: string) {
  requirePerm(d, "collection.record");
  const c = find(d, chitId);
  const amt = payable(c, month);
  if (amt === null) throw new Error(`Month ${month} has not been auctioned yet`);
  if (!c.subscribers.includes(memberId)) throw new Error("Not a subscriber");
  if (paidFor(c, memberId, month)) throw new Error("Already paid");
  if (!accountOf(d, accountId)) throw new Error("Select an account");
  const receipt = `CR-${nextSeq(d, "chitrcpt")}`;
  addTxn(d, { accountId, dir: "in", amount: amt, type: "Chit Instalment", ref: c.no, narration: `${c.no} month ${month} ${memberName(d, memberId)}` });
  c.collections.push({ id: uid(), month, memberId, amount: amt, date: d.businessDate, receipt });
  closeIfDone(c);
}

export function payPrize(d: DB, chitId: string, month: number, accountId: string) {
  requirePerm(d, "finance.post");
  const c = find(d, chitId);
  const a = auctionOf(c, month);
  if (!a) throw new Error("That month has no auction");
  if (a.prizePaid) throw new Error("The prize is already paid");
  if (!accountOf(d, accountId)) throw new Error("Select an account");
  if (!paidFor(c, a.winnerId, month)) throw new Error("The winner must pay this month's instalment first");
  addTxn(d, { accountId, dir: "out", amount: a.prize, type: "Chit Prize Payout", ref: c.no, narration: `${c.no} month ${month} prize ${memberName(d, a.winnerId)}` });
  a.prizePaid = true;
  closeIfDone(c);
}

/** Foreman income earned so far: the commission on every auction held. */
export const commissionEarned = (c: Chit) => c.auctions.reduce((s, a) => s + a.commission, 0);
