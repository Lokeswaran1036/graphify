"use client";

import { Printer, Undo2 } from "lucide-react";
import type { DB } from "@/lib/types";
import { memberName } from "@/lib/engine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Column } from "@/components/ui/data-table";
import { dshort, inr } from "@/lib/utils";
import { PAY_LABEL, loanById } from "../lib/engine";
import type { GoldPayType, GoldPayment } from "../lib/types";
import { LoanLink, MemberLink, sumK } from "./bits";

const TYPE_TONE: Record<GoldPayType, "info" | "warning" | "danger" | "primary" | "success"> = {
  InterestOnly: "info", PartPayment: "warning", Auction: "danger", EMI: "primary", FullRedemption: "success", Foreclosure: "success",
};

export const canReverse = (p: GoldPayment) => !p.reversed && p.type !== "Foreclosure" && p.type !== "Auction";

/** Columns of the payment register (also used by the daily-collection and customer-history reports). */
export function payColumns(db: DB, actions: { onPrint: (p: GoldPayment) => void; onReverse?: (p: GoldPayment) => void }): Column<GoldPayment>[] {
  const num = (id: string, header: string, f: (p: GoldPayment) => number, bold = false): Column<GoldPayment> => ({
    id, header, align: "right", accessor: f, cell: (p) => (bold ? <b>{inr(f(p))}</b> : inr(f(p))),
  });
  return [
    { id: "no", header: "Receipt No", accessor: (p) => p.no, cell: (p) => <button type="button" onClick={() => actions.onPrint(p)} className="font-medium text-primary hover:underline">{p.no}</button> },
    { id: "date", header: "Date", accessor: (p) => p.date, exportValue: (p) => dshort(p.date), cell: (p) => dshort(p.date) },
    { id: "loan", header: "Loan No", accessor: (p) => loanById(db, p.loanId)?.no ?? "", cell: (p) => <LoanLink loan={loanById(db, p.loanId)} /> },
    { id: "member", header: "Member", accessor: (p) => memberName(db, p.memberId), cell: (p) => <MemberLink db={db} id={p.memberId} /> },
    {
      id: "type", header: "Type", accessor: (p) => PAY_LABEL[p.type] + (p.reversed ? " (Reversed)" : ""),
      cell: (p) => (
        <span className="inline-flex items-center gap-1.5">
          <Badge tone={TYPE_TONE[p.type]}>{p.type.replace(/([a-z])([A-Z])/g, "$1 $2")}</Badge>
          {p.reversed && <Badge tone="danger">Reversed</Badge>}
        </span>
      ),
    },
    { id: "mode", header: "Mode", accessor: (p) => p.mode.split(" ")[0] },
    num("principal", "Principal", (p) => p.principal),
    num("interest", "Interest", (p) => p.interest),
    num("penalty", "Penalty", (p) => p.penalty),
    num("total", "Total", (p) => p.total, true),
    {
      id: "act", header: "Action", noExport: true, align: "right",
      cell: (p) => (
        <span className="inline-flex flex-wrap justify-end gap-1">
          <Button variant="ghost" size="icon-sm" aria-label={`Print receipt ${p.no}`} onClick={() => actions.onPrint(p)}><Printer /></Button>
          {actions.onReverse && canReverse(p) && (
            <Button variant="outline" size="sm" onClick={() => actions.onReverse?.(p)}><Undo2 /> Reverse</Button>
          )}
        </span>
      ),
    },
  ];
}

/** Totals row over the receipts that are still valid. */
export function payFooter(rows: GoldPayment[]) {
  const live = rows.filter((r) => !r.reversed);
  return {
    member: `Totals (${live.length} receipts)`,
    principal: inr(sumK(live, "principal")), interest: inr(sumK(live, "interest")), penalty: inr(sumK(live, "penalty")), total: inr(sumK(live, "total")),
  };
}
