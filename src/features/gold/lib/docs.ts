/* Printable gold loan documents (HTML strings for printDocument). All dynamic values are escaped. */
import type { DB } from "@/lib/types";
import { memberOf } from "@/lib/engine";
import { escapeHtml as esc, printDocument } from "@/lib/print";
import { daysBetween, dshow, inr, inr2, num } from "@/lib/utils";
import { dues, itemRate, loanById, memAddr, PAY_LABEL, ratio, schemeOf } from "./engine";
import type { GoldLoan, GoldNotice, GoldPayment } from "./types";

const fx = (n: number, d = 3) => Number(n || 0).toFixed(d);
const blankMember = { name: "—", mobile: "", code: "", address: "", city: "", aadhaar: "" };
const mem = (db: DB, id: string) => memberOf(db, id) ?? blankMember;

export function rupeesWords(value: number): string {
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const t = (x: number) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : ""));
  const h = (x: number) => (x >= 100 ? a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " : "") : "") + t(x % 100);
  const n = Math.round(value);
  if (!n) return "Zero";
  let s = "";
  const cr = Math.floor(n / 1e7);
  const lk = Math.floor((n % 1e7) / 1e5);
  const th = Math.floor((n % 1e5) / 1e3);
  const r = n % 1e3;
  if (cr) s += h(cr) + " Crore ";
  if (lk) s += h(lk) + " Lakh ";
  if (th) s += h(th) + " Thousand ";
  if (r) s += h(r);
  return s.trim();
}

export const itemsText = (l: GoldLoan) => l.items.map((i) => `${i.type} ${fx(i.net)}g`).join(", ");

function itemRows(db: DB, l: GoldLoan) {
  return l.items
    .map(
      (i, k) =>
        `<tr><td>${k + 1}</td><td>${esc(i.type)}${i.desc ? `<br><small>${esc(i.desc)}</small>` : ""}</td><td>${esc(i.purity)} Carat</td><td>${i.pieces}</td><td class="r">${fx(i.gross)}</td><td class="r">${fx(i.stone)}</td><td class="r">${fx(i.net)}</td><td class="r">${inr(num(i.net) * itemRate(db, l, i))}</td></tr>`,
    )
    .join("");
}
const itemHead = "<tr><th>#</th><th>Item</th><th>Purity</th><th>Pcs</th><th>Gross g</th><th>Stone g</th><th>Net g</th><th>Value</th></tr>";

export function ticketHtml(db: DB, l: GoldLoan) {
  const m = mem(db, l.memberId);
  return `<table><tr><th>Loan No</th><td>${esc(l.no)}</td><th>Date</th><td>${dshow(l.date)}</td></tr><tr><th>Customer</th><td>${esc(m.name)} (${esc(m.code)})</td><th>Mobile</th><td>${esc(m.mobile)}</td></tr><tr><th>Loan Amount</th><td>${inr2(l.amount)}</td><th>Net Disbursed</th><td>${inr2(l.amount - l.pf)}</td></tr><tr><th>Interest</th><td>${num(l.rate).toFixed(2)}% p.a.</td><th>Due Date</th><td>${dshow(l.due)}</td></tr><tr><th>Gold Value</th><td>${inr2(l.goldValue)}</td><th>LTV</th><td>${ratio(l.amount, l.goldValue).toFixed(1)}%</td></tr></table><h3>Pledged Items</h3><table>${itemHead}${itemRows(db, l)}</table><p style="margin-top:50px">Customer signature ____________ &nbsp;&nbsp; Cashier ____________ &nbsp;&nbsp; Manager ____________</p>`;
}

export function pledgeHtml(db: DB, l: GoldLoan) {
  const m = mem(db, l.memberId);
  return `<div style="text-align:center;margin:6px 0"><span style="border:1px solid #1f3a6f;color:#1f3a6f;padding:3px 14px;font-weight:700;border-radius:12px">GOLD PLEDGE RECEIPT</span></div><h4>Client Information</h4><table><tr><th>Name</th><td>${esc(m.name)}</td><th>Cust ID</th><td>${esc(m.code)}</td></tr><tr><th>Mobile</th><td>${esc(m.mobile)}</td><th>Address</th><td>${esc(memAddr(m))}</td></tr></table><h4>Pledge Details</h4><table><tr><th>Loan No</th><td>${esc(l.no)}</td><th>Date</th><td>${dshow(l.date)}</td></tr><tr><th>Scheme</th><td>${esc(schemeOf(db, l)?.name ?? "—")}</td><th>Due Date</th><td>${dshow(l.due)}</td></tr><tr><th>Processing Fee</th><td>${inr2(l.pf)}</td><th>Interest Rate</th><td>${num(l.rate).toFixed(2)}% p.a.</td></tr><tr><th>Loan Amount</th><td>${inr2(l.amount)}</td><th>Gold Value</th><td>${inr2(l.goldValue)}</td></tr></table><h4>Pledged Items</h4><table>${itemHead}${itemRows(db, l)}</table><table style="margin-top:50px;border:0"><tr style="height:50px"><td style="border:0;border-top:1px solid #000;text-align:center">Customer</td><td style="border:0;border-top:1px solid #000;text-align:center">Approver</td><td style="border:0;border-top:1px solid #000;text-align:center">Cashier</td></tr></table><h4>Terms &amp; Conditions</h4><ul style="font-size:11px"><li>The ornaments are pledged as security for the loan amount stated above.</li><li>Interest is payable monthly; the loan must be redeemed on or before the due date.</li><li>On default, the Company may auction the ornaments after notice to the borrower.</li><li>The borrower must produce this receipt and valid ID to redeem the pledged ornaments.</li><li>Company is not liable for loss due to natural calamity or force majeure.</li></ul>`;
}

export function agreementHtml(db: DB, l: GoldLoan) {
  const m = mem(db, l.memberId);
  const co = db.company.name;
  return `<div style="font-size:12px;line-height:1.55"><h3 style="text-align:center">GOLD LOAN AGREEMENT</h3><p>This Agreement made and entered into on <b>${dshow(l.date)}</b> day.</p><p><b>BETWEEN:</b> <b>${esc(co)}</b>, having its registered office at ${esc(db.company.address)} ${esc(db.company.city)} (hereinafter referred to as the "Lender"), AND Borrower's Full Name: <b>${esc(m.name)}</b>, residing at ${esc(memAddr(m))} (hereinafter the "Borrower").</p><p><b>WHEREAS:</b> A. The Borrower is the absolute owner of certain gold ornaments/jewellery/coins described in Schedule A (the "Gold Ornaments"). B. The Borrower has approached the Lender for a loan facility against the pledge of the said Gold Ornaments. C. The Lender has agreed to grant a loan subject to the terms hereinafter appearing.</p><p><b>NOW, THIS AGREEMENT WITNESSETH AS FOLLOWS:</b></p><p><b>1. LOAN AMOUNT:</b> The Lender agrees to lend a sum of Loan Amount: ${inr2(l.amount)} (Rupees ${rupeesWords(l.amount)} only).</p><p><b>2. PLEDGE OF GOLD ORNAMENTS:</b> 2.1 The Borrower pledges and delivers the Gold Ornaments (Schedule A) as security for the due repayment of the Loan with interest and all other charges. 2.2 The Borrower declares that the Gold Ornaments are the absolute and unencumbered property of the Borrower. 2.3 The Lender shall have the first and exclusive charge over the Gold Ornaments until the Loan is fully repaid.</p><p><b>3. VALUATION OF GOLD ORNAMENTS:</b> The value of the Gold Ornaments has been assessed at ${inr2(l.goldValue)} (Rupees ${rupeesWords(l.goldValue)} only). The Loan-to-Value (LTV) ratio is ${ratio(l.amount, l.goldValue).toFixed(0)}% of the assessed value.</p><p><b>4. INTEREST RATE:</b> 4.1 The Loan shall carry interest at <b>${num(l.rate)}%</b> per annum. 4.2 Interest shall be calculated on ${l.emi ? `a flat basis and recovered in ${l.emi.n} equated monthly instalments of ${inr2(l.emi.amt)}` : "the outstanding principal on actual days elapsed"}.</p><p><b>5. TENURE &amp; REPAYMENT:</b> The Loan is repayable on or before <b>${dshow(l.due)}</b> (${daysBetween(l.date, l.due)} days). On default, penal interest of ${num(l.penaltyRate)}% per annum applies on the overdue amount.</p><p><b>6. DEFAULT &amp; AUCTION:</b> If the Borrower fails to repay, the Lender may, after notice, sell the Gold Ornaments by public auction and apply the proceeds towards the dues; any surplus shall be returned to the Borrower and any shortfall remains recoverable.</p><p><b>7. REDEMPTION:</b> On full repayment of principal, interest and charges, the Lender shall return the Gold Ornaments to the Borrower against this agreement and valid identification.</p><h4>SCHEDULE A — Gold Ornaments</h4><table>${itemHead}${itemRows(db, l)}</table><p style="margin-top:34px">Borrower: ____________________ &nbsp;&nbsp;&nbsp; For ${esc(co)}: ____________________</p></div>`;
}

export function buybackHtml(db: DB, l: GoldLoan) {
  const m = mem(db, l.memberId);
  const co = db.company.name;
  return `<div style="font-size:12px;line-height:1.55"><h3 style="text-align:center;margin-bottom:0">GOLD BUYBACK AGREEMENT</h3><div style="text-align:center">தங்க திரும்ப கொள்முதல் ஒப்பந்தம்</div><table style="margin-top:10px"><tr><th>THE SELLER (விற்பவர்)</th><th>THE BUYER (வாங்குபவர்)</th></tr><tr><td>Name: ${esc(m.name)}<br>Address: ${esc(memAddr(m))}<br>Aadhaar No: ${esc(m.aadhaar)}<br>Mobile No: ${esc(m.mobile)}</td><td>Name: ${esc(co)}<br>Address: ${esc(db.company.address)}</td></tr></table><table style="margin-top:10px"><tr><th>Agreement Number (Loan Code)</th><td>${esc(l.no)}</td></tr><tr><th>Date</th><td>${dshow(l.date)}</td></tr><tr><th>Amount (Purchase Price)</th><td>${inr2(l.amount)} (${rupeesWords(l.amount)})</td></tr><tr><th>Total Gross Weight</th><td>${fx(l.items.reduce((a, i) => a + i.gross, 0))} g</td></tr><tr><th>Tenure</th><td>${daysBetween(l.date, l.due)} Days</td></tr></table><p>The Seller sells the ornaments listed below to the Buyer for the purchase price above, with the right to buy them back on or before <b>${dshow(l.due)}</b> by paying the purchase price together with the agreed charges (${num(l.rate)}% p.a.).</p><table>${itemHead}${itemRows(db, l)}</table><p style="margin-top:34px">Customer Sign &nbsp;&nbsp;&nbsp; Branch Manager &nbsp;&nbsp;&nbsp; Gold Appraiser</p><p>For ${esc(co)}</p></div>`;
}

export function receiptHtml(db: DB, p: GoldPayment) {
  const l = loanById(db, p.loanId);
  const m = mem(db, p.memberId);
  return `<table><tr><th>Receipt No</th><td>${esc(p.no)}</td><th>Date</th><td>${dshow(p.date)}</td></tr><tr><th>Member</th><td>${esc(m.name)}</td><th>Loan</th><td>${esc(l?.no ?? "—")}</td></tr><tr><th>Type</th><td>${esc(PAY_LABEL[p.type] ?? p.type)}</td><th>Mode</th><td>${esc(p.mode)}${p.ref ? " · " + esc(p.ref) : ""}</td></tr><tr><th>Principal</th><td>${inr2(p.principal)}</td><th>Interest</th><td>${inr2(p.interest)}</td></tr><tr><th>Penalty</th><td>${inr2(p.penalty)}</td><th>Pre-closure charge</th><td>${inr2(p.fcl || 0)}</td></tr><tr><th>Total Received</th><td colspan="3"><b>${inr2(p.total)}</b> (${rupeesWords(p.total)} only)</td></tr></table><p>Received by ${esc(p.by)}</p><p style="margin-top:40px">Customer signature ____________ &nbsp;&nbsp; Cashier ____________</p>`;
}

export function noticeHtml(db: DB, n: GoldNotice, l: GoldLoan) {
  const m = mem(db, l.memberId);
  const d = dues(db, l, n.date);
  return `<p>Notice No: <b>${esc(n.no)}</b> &nbsp; Date: ${dshow(n.date)}</p><p>To,<br><b>${esc(m.name)}</b><br>${esc(memAddr(m))}<br>Mobile: ${esc(m.mobile)}</p><p>Dear ${esc(m.name)},</p><p>Subject: <b>${esc(n.type)}</b> — Gold Loan ${esc(l.no)} dated ${dshow(l.date)} (due ${dshow(l.due)}).</p><p>Our records show that your gold loan is ${d.odDays > 0 ? `overdue by <b>${d.odDays} days</b>` : "due for repayment"}. The following amounts are outstanding as of ${dshow(n.date)}:</p><table><tr><th>Principal</th><td>${inr2(d.P)}</td></tr><tr><th>Interest</th><td>${inr2(d.I)}</td></tr><tr><th>Penalty</th><td>${inr2(d.pen)}</td></tr><tr><th>Total payable</th><td><b>${inr2(d.total)}</b></td></tr></table><p>Pledged ornaments: ${esc(itemsText(l))}.</p><p>${n.type.startsWith("Final") ? "Please clear the dues within 7 days of this notice, failing which the pledged ornaments will be put up for public auction without further notice, as per the loan agreement." : "Kindly pay the dues immediately to avoid penal charges and further action."}</p><p style="margin-top:40px">For ${esc(db.company.name)}<br>Authorised Signatory</p>`;
}

export const printReceipt = (db: DB, p: GoldPayment) => printDocument(db, "Payment Receipt " + p.no, receiptHtml(db, p));
export const printTicket = (db: DB, l: GoldLoan) => printDocument(db, "Gold Loan Ticket — " + l.no, ticketHtml(db, l));
export function printNotice(db: DB, n: GoldNotice) {
  const l = loanById(db, n.loanId);
  if (l) printDocument(db, `${n.type} — ${l.no}`, noticeHtml(db, n, l));
}

export function releaseNoteHtml(db: DB, l: GoldLoan, rel: GoldLoan["items"], principalPaid: number, outstanding: number) {
  return `<p>Loan ${esc(l.no)} — ${esc(mem(db, l.memberId).name)} — ${dshow(db.businessDate)}</p><table><tr><th>Item</th><th>Purity</th><th>Net g</th></tr>${rel.map((i) => `<tr><td>${esc(i.type)}</td><td>${esc(i.purity)}ct</td><td>${fx(i.net)}</td></tr>`).join("")}</table><p>Principal paid ${inr2(principalPaid)} · outstanding now ${inr2(outstanding)}</p><p style="margin-top:40px">Customer signature ____________ &nbsp; Manager ____________</p>`;
}
