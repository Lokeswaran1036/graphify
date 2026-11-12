import type { DB } from "@/lib/types";
import { accountOf, memberOf } from "@/lib/engine";
import { printDocument, escapeHtml as esc } from "@/lib/print";
import { dshow, inr2 } from "@/lib/utils";
import { PAY_LABEL, dues, gold, memAddr } from "../lib/engine";
import type { GoldForeclosure, GoldNotice, GoldPayment } from "../lib/types";
import { itemsTxt } from "./bits";

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (x: number) => (x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? ` ${ONES[x % 10]}` : ""));
const three = (x: number) => (x >= 100 ? `${ONES[Math.floor(x / 100)]} Hundred${x % 100 ? " " : ""}` : "") + two(x % 100);

/** Indian-style amount in words (rupees only). */
export function rupeesWords(amount: number): string {
  const n = Math.round(amount);
  if (!n) return "Zero";
  const parts: [number, string][] = [[Math.floor(n / 1e7), "Crore"], [Math.floor((n % 1e7) / 1e5), "Lakh"], [Math.floor((n % 1e5) / 1e3), "Thousand"]];
  const head = parts.filter(([v]) => v).map(([v, u]) => `${three(v)} ${u}`).join(" ");
  const tail = n % 1e3 ? three(n % 1e3) : "";
  return [head, tail].filter(Boolean).join(" ");
}

export function printReceipt(db: DB, p: GoldPayment) {
  const l = gold(db).loans.find((x) => x.id === p.loanId);
  const m = memberOf(db, p.memberId);
  printDocument(
    db,
    `Payment Receipt ${p.no}`,
    `<table><tr><th>Receipt No</th><td>${esc(p.no)}</td><th>Date</th><td>${dshow(p.date)}</td></tr><tr><th>Member</th><td>${esc(m?.name ?? "—")}</td><th>Loan</th><td>${esc(l?.no ?? "—")}</td></tr><tr><th>Type</th><td>${esc(PAY_LABEL[p.type] ?? p.type)}</td><th>Mode</th><td>${esc(p.mode)}${p.ref ? ` · ${esc(p.ref)}` : ""}</td></tr><tr><th>Principal</th><td>${inr2(p.principal)}</td><th>Interest</th><td>${inr2(p.interest)}</td></tr><tr><th>Penalty</th><td>${inr2(p.penalty)}</td><th>Pre-closure charge</th><td>${inr2(p.fcl || 0)}</td></tr><tr><th>Total Received</th><td colspan="3"><b>${inr2(p.total)}</b> (${rupeesWords(p.total)} only)</td></tr></table><p>Received by ${esc(p.by)}</p><p style="margin-top:40px">Customer signature ____________ &nbsp;&nbsp; Cashier ____________</p>`,
  );
}

export function printNotice(db: DB, n: GoldNotice) {
  const l = gold(db).loans.find((x) => x.id === n.loanId);
  if (!l) return;
  const m = memberOf(db, l.memberId);
  const d = dues(db, l, n.date);
  const final = n.type.startsWith("Final");
  printDocument(
    db,
    `${n.type} — ${l.no}`,
    `<p>Notice No: <b>${n.no}</b> &nbsp; Date: ${dshow(n.date)}</p><p>To,<br><b>${esc(m?.name)}</b><br>${esc(m ? memAddr(m) : "")}<br>Mobile: ${esc(m?.mobile)}</p><p>Dear ${esc(m?.name)},</p><p>Subject: <b>${esc(n.type)}</b> — Gold Loan ${l.no} dated ${dshow(l.date)} (due ${dshow(l.due)}).</p><p>Our records show that your gold loan is ${d.odDays > 0 ? `overdue by <b>${d.odDays} days</b>` : "due for repayment"}. The following amounts are outstanding as of ${dshow(n.date)}:</p><table><tr><th>Principal</th><td>${inr2(d.P)}</td></tr><tr><th>Interest</th><td>${inr2(d.I)}</td></tr><tr><th>Penalty</th><td>${inr2(d.pen)}</td></tr><tr><th>Total payable</th><td><b>${inr2(d.total)}</b></td></tr></table><p>Pledged ornaments: ${esc(itemsTxt(l))}.</p><p>${final ? "Please clear the dues within 7 days of this notice, failing which the pledged ornaments will be put up for public auction without further notice, as per the loan agreement." : "Kindly pay the dues immediately to avoid penal charges and further action."}</p><p style="margin-top:40px">For ${esc(db.company.name)}<br>Authorised Signatory</p>`,
  );
}

export function printForeclosureReceipt(db: DB, fc: GoldForeclosure) {
  const m = memberOf(db, fc.memberId);
  const ac = accountOf(db, fc.accountId);
  const loanNo = (id: string) => gold(db).loans.find((x) => x.id === id)?.no ?? "";
  const rows = fc.rows
    .map((r) => `<tr><td>${esc(loanNo(r.loanId))}</td><td>Gold</td><td>${inr2(r.principal)}</td><td>${inr2(r.interest)}</td><td>${inr2(r.penalty)}</td><td>${inr2(r.fcl)}</td><td>${inr2(r.total)}</td></tr>`)
    .join("");
  printDocument(
    db,
    `Foreclosure Receipt ${fc.no}`,
    `<p>Receipt No: <b>${fc.no}</b> &nbsp; Date: ${dshow(fc.date)}</p><p>Borrower: <b>${esc(m?.name)}</b> (${esc(m?.code)}) · ${esc(m?.mobile)}</p><table><tr><th>Loan No</th><th>Type</th><th>Principal</th><th>Interest</th><th>Penalty</th><th>FCL</th><th>Total Paid</th></tr>${rows}<tr><th colspan="6">Total Received</th><th>${inr2(fc.total)}</th></tr></table><p>Payment mode: ${esc(fc.mode)} ${fc.ref ? `· ${esc(fc.ref)}` : ""} · Account: ${esc(ac?.name ?? "")}</p><p style="margin-top:40px">Customer signature ____________ &nbsp;&nbsp; Cashier ____________</p>`,
  );
}
