/* Printable loan documents (card, agreement packet, notices, mandate, receipt). Each builder returns trusted HTML
   for `printDocument`; every dynamic value is escaped. */
import type { DB, Payment } from "@/lib/types";
import { FREQ, branchName, groupName, instDone, loanStats, memberName, memberOf, staffName } from "@/lib/engine";
import { loanCycle, loanIrr } from "@/lib/domain/loan-ops";
import type { LoanRequest } from "@/lib/domain/loan-requests";
import { dshort, dshow, inr2, num } from "@/lib/utils";
import { escapeHtml as esc } from "@/lib/print";

export const PACKET_CSS = ".pb{page-break-after:always;margin-bottom:24px}.pb:last-child{page-break-after:auto}.c{text-align:center}.sig td{border:0;text-align:center;padding-top:30px}";

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

/** Amount in Indian words (crore / lakh / thousand). */
export function amountInWords(value: number): string {
  let n = Math.round(value);
  if (!n) return "Zero";
  const two = (x: number) => (x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? " " + ONES[x % 10] : ""));
  const three = (x: number) => (x >= 100 ? ONES[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " : "") : "") + (x % 100 ? two(x % 100) : "");
  let s = "";
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const lk = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  if (cr) s += three(cr) + " Crore ";
  if (lk) s += two(lk) + " Lakh ";
  if (th) s += two(th) + " Thousand ";
  if (n) s += three(n);
  return s.trim();
}

export function productName(db: DB, l: LoanRequest): string {
  if (l.productId) return db.products.find((p) => p.id === l.productId)?.name ?? "—";
  if (l.schemeId) return db.schemes.find((p) => p.id === l.schemeId)?.name ?? "Custom";
  return "Custom";
}

const coNames = (db: DB, l: LoanRequest) => (l.coIds ?? []).map((id) => memberName(db, id)).join(", ") || "—";
const memAddr = (m: { address: string; city: string }) => [m.address, m.city].filter(Boolean).join(", ") || "—";
const sigs = (...names: string[]) => `<table class="sig" style="margin-top:46px"><tr>${names.map((x) => `<td>______________________<br><span style="font-size:10px">${esc(x)}</span></td>`).join("")}</tr></table>`;
const head = (db: DB, l: LoanRequest, en: string, ta: string, lang: Lang) =>
  `<div class="c" style="margin:6px 0 10px"><div style="font-size:10px">Branch: ${esc(branchName(db, l.branchId))} &nbsp; Loan No: ${esc(l.no)}</div><h3 style="margin:10px 0 2px">${esc(en.toUpperCase())}</h3>${lang === "ta" ? `<div style="font-size:13px">${ta}</div>` : ""}</div>`;

export type Lang = "en" | "ta";
interface DocDef { title: string; ta: string; render: (db: DB, l: LoanRequest, lang: Lang) => string }

const promissoryNote = (db: DB, l: LoanRequest, name: string, addr: string, lang: Lang, role: string) =>
  `${head(db, l, `Micro Finance Loan — ${role} Demand Promissory Note`, "கேட்டவுடன் செலுத்தும் உறுதிமொழிப் பத்திரம்", lang)}<p>On demand, I / we, <b>${esc(name)}</b>${addr ? `, residing at ${esc(addr)},` : ""} jointly and severally promise to pay to <b>${esc(db.company.name)}</b> or order the sum of <b>${inr2(l.amount)}</b> (Rupees ${amountInWords(l.amount)} only) together with interest at ${num(l.rate).toFixed(2)}% per annum, for value received under loan no. ${esc(l.no)}.</p><p>Date: ${dshow(l.disbDate)} &nbsp; Place: ____________</p><div style="margin-top:20px;border:1px dashed #888;width:90px;height:70px;text-align:center;font-size:9px;padding-top:26px">Revenue stamp</div>${sigs(role + " Signature")}`;

const DOC_DEFS: Record<string, DocDef> = {
  app: {
    title: "Micro Finance Loan Application", ta: "நுண்கடன் விண்ணப்பம்",
    render: (db, l, lang) => {
      const m = memberOf(db, l.memberId)!;
      return `${head(db, l, "Micro Finance Loan Application", "நுண்கடன் விண்ணப்பம்", lang)}<table><tr><th colspan="4">APPLICANT DETAILS</th></tr><tr><td>Applicant Name</td><td>${esc(m.name)}</td><td>Gender</td><td>${esc(m.gender || "—")}</td></tr><tr><td>Mobile Number</td><td>${esc(m.mobile)}</td><td>Member Code</td><td>${esc(m.code)}</td></tr><tr><td>Date of Birth</td><td>${esc(m.dob ? dshow(m.dob) : "—")}</td><td>Occupation</td><td>${esc(m.occupation || "—")}</td></tr><tr><td>Address</td><td colspan="3">${esc(memAddr(m))}</td></tr><tr><td>Aadhaar Number</td><td>${esc(m.aadhaar || "—")}</td><td>PAN Number</td><td>${esc(m.pan || "—")}</td></tr><tr><th colspan="4">LOAN DETAILS</th></tr><tr><td>Loan Amount</td><td>${inr2(l.amount)}</td><td>Tenure</td><td>${l.tenure} ${FREQ[l.freq].label}s</td></tr><tr><td>Loan Cycle</td><td>${loanCycle(db, l)}</td><td>Instalment Type</td><td>${l.freq}</td></tr><tr><td>EMI</td><td>${inr2(l.emi)}</td><td>Product Name</td><td>${esc(productName(db, l))}</td></tr><tr><td>Loan Type</td><td>MFI Loan</td><td>Loan Purpose</td><td>${esc(l.purpose || "—")}</td></tr><tr><th colspan="4">REFERENCE DETAILS</th></tr><tr><td>Co-applicant(s)</td><td>${esc(coNames(db, l))}</td><td>Field Agent</td><td>${esc(staffName(db, l.agentId))}</td></tr></table>${sigs("Signature of Applicant", "Field Agent", "Branch Manager")}`;
    },
  },
  agr: {
    title: "Applicant Micro Finance Loan Agreement", ta: "நுண்கடன் ஒப்பந்தம்",
    render: (db, l, lang) => {
      const m = memberOf(db, l.memberId)!;
      return `${head(db, l, "Applicant Micro Finance Loan Agreement", "நுண்கடன் ஒப்பந்தம்", lang)}<p>This Loan Agreement, dated <b>${dshow(l.disbDate)}</b>, has been executed by and between <b>${esc(db.company.name)}</b> (the "Company"), having its registered office at ${esc(db.company.address || "—")}, and <b>${esc(m.name)}</b>, residing at ${esc(memAddr(m))} (the "Applicant").</p><p>The Applicant has requested a loan of <b>${inr2(l.amount)}</b> (Rupees ${amountInWords(l.amount)} only) and the Company has agreed to lend it on the following terms:</p><ol><li>The Company shall disburse a net amount of ${inr2(l.netDisb)} after deducting processing fee ${inr2(l.pf)}, insurance ${inr2(l.ins)}${l.doc ? `, document charge ${inr2(l.doc)}` : ""}${l.gst ? `, GST ${inr2(l.gst)}` : ""}.</li><li>The loan carries interest at ${num(l.rate).toFixed(2)}% p.a. (${l.method} method) and is repayable in ${l.tenure} ${l.freq.toLowerCase()} instalments of ${inr2(l.emi)}, the first falling due on ${dshow(l.firstEmi)}.</li><li>The Applicant shall use the loan only for the purpose stated: ${esc(l.purpose || "—")}.</li><li>On default, penalty as per scheme may be levied on overdue amounts; the Company may recall the entire outstanding on continued default.</li><li>The Applicant may pre-close the loan by paying the outstanding principal and accrued interest${l.preclosePct ? ` plus ${l.preclosePct}% pre-closure charge (waived after ${l.lockIn || 0} days)` : ""}.</li><li>Disputes shall first be referred to mediation and then to arbitration under the Arbitration and Conciliation Act, 1996.</li></ol><p><b>Declaration:</b> I/We have read and understood the terms and conditions of this agreement, including the repayment schedule, and agree to abide by them.</p>${sigs("Borrower Signature", "Co-Borrower / Guarantor", "Field Agent", "Authorised Signatory")}`;
    },
  },
  pn: {
    title: "Micro Finance Loan — Applicant Demand Promissory Note", ta: "கேட்டவுடன் செலுத்தும் உறுதிமொழிப் பத்திரம்",
    render: (db, l, lang) => { const m = memberOf(db, l.memberId)!; return promissoryNote(db, l, m.name, memAddr(m), lang, "Applicant"); },
  },
  pnco: {
    title: "Micro Finance Loan — Co-Applicant Demand Promissory Note", ta: "இணை விண்ணப்பதாரர் உறுதிமொழிப் பத்திரம்",
    render: (db, l, lang) => promissoryNote(db, l, coNames(db, l) === "—" ? "____________________" : coNames(db, l), "", lang, "Co-Applicant"),
  },
  decl: {
    title: "Declaration for Signing in Vernacular Language", ta: "அறிவிப்பு",
    render: (db, l, lang) => {
      const m = memberOf(db, l.memberId)!;
      return `${head(db, l, "Declaration for Signing in Vernacular Language", "அறிவிப்பு", lang)}<p>I / We <b>${esc(staffName(db, l.agentId))}</b>, residing at ____________________, hereby declare that I have read out and explained, in the vernacular language, the contents and nature of the Loan Agreement and all other documents required to avail the loan facility from <b>${esc(db.company.name)}</b> to <b>${esc(m.name)}</b>, who is acknowledging the same.</p><p>She / he is signing all the documents and agreements in the vernacular language after understanding the same. Her / his signature is duly attested by me hereunder.</p><p>Place: ______________ &nbsp; Date: ${dshow(l.disbDate)}</p>${sigs("Name & Signature of Applicant", "Deponent — People Officer")}`;
    },
  },
  rcpt: {
    title: "Receipt of Loan Amount", ta: "கடன் தொகை பெற்றுக்கொண்ட ரசீது",
    render: (db, l, lang) => {
      const m = memberOf(db, l.memberId)!;
      return `${head(db, l, "Receipt of Loan Amount", "கடன் தொகை பெற்றுக்கொண்ட ரசீது", lang)}<p>Received from <b>${esc(db.company.name)}</b> a sum of <b>${inr2(l.netDisb)}</b> (Rupees ${amountInWords(l.netDisb)} only) towards the net proceeds of loan no. <b>${esc(l.no)}</b> sanctioned for ${inr2(l.amount)}, after deduction of processing fee ${inr2(l.pf)}, insurance ${inr2(l.ins)}${l.doc ? `, document charge ${inr2(l.doc)}` : ""}.</p><table><tr><td>Mode</td><td>${esc(l.mode || "—")}</td><td>Date</td><td>${dshow(l.disbDate)}</td></tr><tr><td>Borrower</td><td>${esc(m.name)}</td><td>Member code</td><td>${esc(m.code)}</td></tr></table>${sigs("Signature / Thumb impression of Borrower", "Field Agent")}`;
    },
  },
  dpn: {
    title: "Micro Finance Loan — Demand Promissory Note", ta: "கேட்டவுடன் செலுத்தும் உறுதிமொழிப் பத்திரம்",
    render: (db, l, lang) => { const m = memberOf(db, l.memberId)!; return promissoryNote(db, l, m.name, memAddr(m), lang, "Borrower"); },
  },
  ins: {
    title: "Approval for Insurance Premium", ta: "காப்பீட்டுக் கட்டணத்திற்கான ஒப்புதல்",
    render: (db, l, lang) => {
      const m = memberOf(db, l.memberId)!;
      return `${head(db, l, "Approval for Insurance Premium", "காப்பீட்டுக் கட்டணத்திற்கான ஒப்புதல்", lang)}<p class="c"><b>CONSENT FOR SETTLEMENT OF INSURANCE PROCEEDS</b></p><p>I, <b>${esc(m.name)}</b>, holding loan number <b>${esc(l.no)}</b> dated ${dshow(l.disbDate)}, in the event of my death, hereby consent that the insurance amount will be set off initially against the outstanding balance on the loan. Thereafter, the outstanding amount, if any, will be paid to my legal heirs or beneficiaries.</p><table><tr><td>Insurance Premium</td><td>${inr2(l.ins)}</td><td>Nominee</td><td>${esc(coNames(db, l))}</td></tr><tr><td>Loan Amount</td><td>${inr2(l.amount)}</td><td>Nominee Mobile</td><td></td></tr></table>${sigs("Customer Signature")}`;
    },
  },
};

export const DOC_OPTIONS = Object.entries(DOC_DEFS).map(([key, d]) => ({ key, title: d.title }));
export const DOC_KEYS = Object.keys(DOC_DEFS);

/** Selected documents, one per page. */
export const documentPacket = (db: DB, l: LoanRequest, keys: string[], lang: Lang) =>
  keys.map((k) => `<div class="pb">${DOC_DEFS[k].render(db, l, lang)}</div>`).join("");

const scheduleRows = (l: LoanRequest) => {
  let bal = l.amount;
  return l.schedule
    .map((s) => {
      bal -= s.principal;
      return `<tr><td>${s.n}</td><td>${dshort(s.due)}</td><td class="r">${s.principal}</td><td class="r">${s.interest}</td><td class="r">${s.total}</td><td class="r">${Math.max(0, bal)}</td><td>${s.paidOn ? dshort(s.paidOn) : ""}</td><td></td></tr>`;
    })
    .join("");
};
const SCHEDULE_HEAD = `<tr><th>Inst No</th><th>Due Date</th><th class="r">Principal</th><th class="r">Interest</th><th class="r">Instalment</th><th class="r">Outstanding</th><th>Collection Date</th><th>Sign</th></tr>`;

/** The full loan card with customer pledge, repayment schedule and APR computation. */
export function loanCardHtml(db: DB, l: LoanRequest): string {
  const m = memberOf(db, l.memberId)!;
  const maturity = l.schedule[l.schedule.length - 1].due;
  const fees = l.pf + l.ins + (l.doc || 0) + (l.gst || 0);
  const gross = l.grossNet != null ? l.grossNet : l.netDisb;
  return `<table><tr><th colspan="4" class="c">LOAN CARD</th></tr><tr><td>Branch Name</td><td>${esc(branchName(db, l.branchId))}</td><td>Borrower's Name</td><td><b>${esc(m.name)}</b></td></tr><tr><td>Centre / Group Details</td><td>${l.groupId ? esc(groupName(db, l.groupId)) : "—"}</td><td>Customer ID</td><td>${esc(m.code)}</td></tr><tr><td>Loan ID</td><td>${esc(l.no)}</td><td>Loan Cycle</td><td>${loanCycle(db, l)}</td></tr><tr><td>Contact No</td><td>${esc(m.mobile)}</td><td>Co-Applicant / Nominee</td><td>${esc(coNames(db, l))}</td></tr><tr><td>Address</td><td colspan="3">${esc(memAddr(m))}</td></tr></table>
<table><tr><th colspan="4" class="c">LOAN DETAILS</th></tr><tr><td>Loan Amount</td><td>${inr2(l.amount)}</td><td>Product</td><td>${esc(productName(db, l))}</td></tr><tr><td>Purpose of Loan</td><td>${esc(l.purpose || "—")}</td><td>Repayment Frequency</td><td>${l.freq}</td></tr><tr><td>Loan Tenure</td><td>${l.tenure} ${FREQ[l.freq].label}s</td><td>Processing Fee</td><td>${inr2(l.pf)}</td></tr><tr><td>Net Disbursed</td><td>${inr2(l.netDisb)}</td><td>Insurance Premium</td><td>${inr2(l.ins)}</td></tr><tr><td>Disbursement Date</td><td>${dshow(l.disbDate)}</td><td>Document Charge</td><td>${inr2(l.doc || 0)}</td></tr><tr><td>Maturity Date</td><td>${dshow(maturity)}</td><td>EMI</td><td>${inr2(l.emi)}</td></tr></table>
<table><tr><th>CUSTOMER HELPLINE</th></tr><tr><td>For any complaint / grievance / suggestion / feedback contact the lender at ${esc(db.company.phone || "")} ${esc(db.company.email || "")}. Grievance Redressal / Nodal Officer: ____________</td></tr><tr><th>CUSTOMER PLEDGE</th></tr><tr><td>I will attend the weekly / monthly meetings regularly. I will use the loan only for the purpose for which it has been taken. I will pay the instalments on time at my group / centre.</td></tr><tr><th>THE SAFE PATH TO LOAN CLOSURE</th></tr><tr><td>To pre-close your loan before maturity, visit your branch and close the loan only through the Branch Manager. After the final payment, collect a receipt marked "Loan Closed".${l.preclosePct ? ` Pre-closure charge: ${l.preclosePct}% of outstanding principal${l.lockIn ? ` (waived after ${l.lockIn} days)` : ""}.` : ""}</td></tr></table>
<h3>REPAYMENT SCHEDULE</h3><table>${SCHEDULE_HEAD}${scheduleRows(l)}</table>
<h3>COMPUTATION OF APR</h3><table><tr><th>Sr</th><th>Parameter</th><th>Details</th></tr><tr><td>1</td><td>Sanctioned loan amount (Rupees)</td><td>${l.amount}</td></tr><tr><td>2</td><td>Loan term</td><td>${l.tenure} ${FREQ[l.freq].label}s</td></tr><tr><td>3</td><td>Type of instalment</td><td>${l.freq}</td></tr><tr><td>4</td><td>Amount of each EMI</td><td>${l.emi}</td></tr><tr><td>5</td><td>Total interest charged</td><td>${l.totalInterest}</td></tr><tr><td>6</td><td>Fees &amp; charges deducted (processing + insurance + document + GST)</td><td>${fees}</td></tr><tr><td>7</td><td>Net disbursed amount</td><td>${gross}</td></tr><tr><td>8</td><td>Total repayable by borrower</td><td>${l.schedule.reduce((a, s) => a + s.total, 0)}</td></tr><tr><td>9</td><td><b>Effective Interest Rate (APR / IRR, % p.a.)</b></td><td><b>${loanIrr(l).toFixed(2)}%</b></td></tr></table>`;
}

/** The older, shorter card: customer, schedule and a simple annual cost. */
export function classicCardHtml(db: DB, l: LoanRequest): string {
  const m = memberOf(db, l.memberId)!;
  const years = l.tenure / FREQ[l.freq].n;
  const apr = (((l.totalInterest + l.pf + l.ins + (l.gst || 0)) / l.amount / years) * 100).toFixed(2);
  return `<table><tr><th>Customer</th><td>${esc(m.name)} (${esc(m.code)})</td><th>Loan No</th><td>${esc(l.no)}</td></tr><tr><th>Branch</th><td>${esc(branchName(db, l.branchId))}</td><th>CSO</th><td>${esc(staffName(db, l.agentId))}</td></tr></table><h3>REPAYMENT SCHEDULE</h3><table>${SCHEDULE_HEAD}${scheduleRows(l)}</table><h3>COMPUTATION OF APR</h3><table><tr><td>Loan amount</td><td class="r">${l.amount}</td></tr><tr><td>Loan term</td><td class="r">${l.tenure} ${FREQ[l.freq].label}s</td></tr><tr><td>EMI</td><td class="r">${l.emi}</td></tr><tr><td>Total interest charged</td><td class="r">${l.totalInterest}</td></tr><tr><td>Fees (processing + insurance + GST)</td><td class="r">${l.pf + l.ins + (l.gst || 0)}</td></tr><tr><td>Net disbursed</td><td class="r">${l.netDisb}</td></tr><tr><td>Total to be paid by borrower</td><td class="r">${l.schedule.reduce((a, s) => a + s.total, 0) + (l.advInt || 0)}</td></tr><tr><td>Annualised cost (simple, % p.a. of principal)</td><td class="r">${apr}%</td></tr></table>`;
}

export function classicAgreementHtml(db: DB, l: LoanRequest): string {
  const m = memberOf(db, l.memberId)!;
  return `<p>This agreement is made on <b>${dshow(l.disbDate)}</b> between <b>${esc(db.company.name)}</b> (the Lender) and <b>${esc(m.name)}</b>, ${esc(m.address || "")} ${esc(m.city || "")}, Mobile ${esc(m.mobile)} (the Borrower).</p><table><tr><th>Loan No</th><td>${esc(l.no)}</td><th>Principal</th><td>${inr2(l.amount)}</td></tr><tr><th>Interest rate</th><td>${l.rate}% p.a. (${l.method})</td><th>Tenure</th><td>${l.tenure} ${FREQ[l.freq].label}s (${l.freq})</td></tr><tr><th>EMI</th><td>${inr2(l.emi)}</td><th>First EMI</th><td>${dshow(l.firstEmi)}</td></tr></table><p>The Borrower agrees to repay the loan in equated instalments as per the attached schedule, and acknowledges receipt of the net disbursed amount of <b>${inr2(l.netDisb)}</b> after deduction of processing fee ${inr2(l.pf)}, insurance ${inr2(l.ins)}.</p><p style="margin-top:60px">Borrower signature ______________ &nbsp;&nbsp;&nbsp; Lender signature ______________</p>`;
}

/** Overdue notice, or null when nothing is overdue. */
export function overdueNoticeHtml(db: DB, l: LoanRequest): string | null {
  const s = loanStats(db, l);
  if (!s.overdue) return null;
  const m = memberOf(db, l.memberId)!;
  const since = l.schedule.find((x) => !instDone(x))!.due;
  return `<p>Date: ${dshow(db.businessDate)}</p><p>To,<br><b>${esc(m.name)}</b><br>${esc(memAddr(m))}<br>Mobile ${esc(m.mobile)}</p><p><b>Subject: Notice for overdue instalments on loan ${esc(l.no)}</b></p><p>Dear ${esc(m.name)}, our records show that ${s.overdueCnt} instalment(s) of your loan are overdue since ${dshow(since)} (${s.odDays} days). The total overdue amount is <b>${inr2(s.overdue)}</b> and the outstanding principal is ${inr2(s.out)}.</p><p>Please pay the overdue amount at your branch / collection centre within 7 days to avoid penal charges and further recovery action as per the loan agreement.</p>${sigs("Branch Manager", "Borrower acknowledgement")}`;
}

export function mandateHtml(db: DB, l: LoanRequest): string {
  const m = memberOf(db, l.memberId)!;
  return `<table><tr><th colspan="4" class="c">DEBIT MANDATE (NACH / eMandate)</th></tr><tr><td>Sponsor / Lender</td><td>${esc(db.company.name)}</td><td>Loan No</td><td>${esc(l.no)}</td></tr><tr><td>Account holder</td><td>${esc(m.name)}</td><td>Mobile</td><td>${esc(m.mobile)}</td></tr><tr><td>Bank name</td><td></td><td>Account number</td><td></td></tr><tr><td>IFSC</td><td></td><td>Amount (max per debit)</td><td>${inr2(l.emi)}</td></tr><tr><td>Frequency</td><td>${l.freq}</td><td>Debit from</td><td>${dshow(l.firstEmi)} to ${dshow(l.schedule[l.schedule.length - 1].due)}</td></tr></table><p>I hereby authorise the lender to debit my account for the EMI as per the repayment schedule of the above loan.</p>${sigs("Account holder signature", "Branch seal")}`;
}

export function receiptHtml(db: DB, pay: Payment, loanNo: string): string {
  return `<table><tr><th>Receipt</th><td>${esc(pay.receipt)}</td><th>Date</th><td>${dshow(pay.date)}</td></tr><tr><th>Member</th><td>${esc(memberName(db, pay.memberId))}</td><th>Loan</th><td>${esc(loanNo)}</td></tr><tr><th>Principal</th><td>${inr2(pay.principal)}</td><th>Interest</th><td>${inr2(pay.interest)}</td></tr><tr><th>Penalty</th><td>${inr2(pay.penalty)}</td><th>Total received</th><td><b>${inr2(pay.total)}</b></td></tr><tr><th>Mode</th><td>${esc(pay.mode)}</td><th>Received by</th><td>${esc(pay.by)}</td></tr></table>`;
}
