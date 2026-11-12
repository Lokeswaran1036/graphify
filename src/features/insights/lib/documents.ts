/* Printable documents of the collection screens (all text is escaped). */
import type { DB, Payment } from "@/lib/types";
import { loanOf, memberName } from "@/lib/engine";
import { dshow, inr2 } from "@/lib/utils";
import { escapeHtml as esc } from "@/lib/print";

export function receiptsHtml(db: DB, pays: Payment[]): string {
  return pays
    .map((p) => {
      const l = loanOf(db, p.loanId);
      return `<div style="border:1px dashed #666;padding:8px;margin:8px 0;page-break-inside:avoid"><b>${esc(db.company.name)}</b> — Receipt <b>${esc(p.receipt)}</b> · ${esc(dshow(p.date))}<br>Member: ${esc(memberName(db, p.memberId))} · Loan ${esc(l?.no ?? "")}<br>Principal ${inr2(p.principal)} · Interest ${inr2(p.interest)} · Penalty ${inr2(p.penalty)} · <b>Total ${inr2(p.total)}</b> (${esc(p.mode)})</div>`;
    })
    .join("");
}

export const PURPOSES = ["Income Generation Loan (IGL)", "Agriculture", "Livestock", "Small Business", "Education", "Home Improvement", "Medical"];
