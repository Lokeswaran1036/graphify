"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Printer } from "lucide-react";
import type { DB } from "@/lib/types";
import { accountOf, branchName, memberOf } from "@/lib/engine";
import { EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV, SectionLabel } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page";
import { dshow, inr2 } from "@/lib/utils";
import { gold, loanById } from "../lib/engine";
import { Badge } from "@/components/ui/badge";
import { sumK, withGold } from "./bits";
import { printForeclosureReceipt } from "./print";

const th = "px-3 py-2.5 font-semibold text-right";
const td = "border-t border-border px-3 py-2 text-right";

function FclReceipt({ db }: { db: DB }) {
  const { id } = useParams<{ id: string }>();
  const fc = gold(db).fcls.find((x) => x.id === id);
  if (!fc) return <EmptyState title="Receipt not found" action={<Button asChild variant="outline"><Link href="/gold/receipts">Back to receipts</Link></Button>} />;
  const m = memberOf(db, fc.memberId);
  const ac = accountOf(db, fc.accountId);
  const first = loanById(db, fc.rows[0]?.loanId ?? "");

  return (
    <>
      <PageHeader
        backHref="/gold/receipts" title="Foreclosure successful" meta={<Badge tone="success" dot>{fc.no}</Badge>}
        description={`Receipt ${fc.no} · ${dshow(fc.date)} · ${fc.rows.length} loan(s) closed`}
        actions={
          <>
            <Button asChild variant="outline"><Link href={`/gold/member/${fc.memberId}`}>Member profile</Link></Button>
            <Button onClick={() => printForeclosureReceipt(db, fc)}><Printer /> Print receipt</Button>
          </>
        }
      />
      <Card className="mb-4 border-success/30 bg-success-soft/40">
        <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 pt-5">
          <span className="grid size-10 place-items-center rounded-full bg-success text-white"><CheckCircle2 className="size-5" /></span>
          <div className="min-w-48 flex-1"><SectionLabel>Company / branch</SectionLabel><p className="font-semibold">{db.company.name}</p><p className="text-[13px] text-muted-foreground">{branchName(db, first?.branchId ?? "")}</p></div>
          <div className="min-w-48 sm:text-right"><SectionLabel>Borrower</SectionLabel><p className="font-semibold">{m?.name ?? "—"}</p><p className="text-[13px] text-muted-foreground">{m?.code} · {m?.mobile}</p></div>
        </CardContent>
      </Card>
      <Card className="mb-4">
        <CardHeader title="Closed loans — breakdown" />
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="tabular w-full min-w-[640px] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr><th className={`${th} text-left`}>#</th><th className={`${th} text-left`}>Loan</th><th className={th}>Principal</th><th className={th}>Interest</th><th className={th}>Penalty</th><th className={th}>FCL charge</th><th className={th}>Total paid</th></tr>
              </thead>
              <tbody>
                {fc.rows.map((r, i) => (
                  <tr key={r.payId}>
                    <td className="border-t border-border px-3 py-2">{i + 1}</td>
                    <td className="border-t border-border px-3 py-2"><Link className="font-medium text-primary hover:underline" href={`/gold/loans/${r.loanId}`}>{loanById(db, r.loanId)?.no}</Link></td>
                    <td className={td}>{inr2(r.principal)}</td><td className={td}>{inr2(r.interest)}</td><td className={td}>{inr2(r.penalty)}</td><td className={td}>{r.fcl ? inr2(r.fcl) : "—"}</td>
                    <td className={`${td} font-semibold text-success`}>{inr2(r.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted/60 font-semibold">
                <tr>
                  <td className="px-3 py-2.5" colSpan={2}>Total received</td>
                  <td className={td}>{inr2(sumK(fc.rows, "principal"))}</td><td className={td}>{inr2(sumK(fc.rows, "interest"))}</td><td className={td}>{inr2(sumK(fc.rows, "penalty"))}</td><td className={td}>{inr2(sumK(fc.rows, "fcl"))}</td><td className={td}>{inr2(fc.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
      <Card className="max-w-xl">
        <CardHeader title="Payment details" />
        <CardContent>
          <KV label="Mode">{fc.mode}</KV>
          {fc.ref && <KV label="Reference">{fc.ref}</KV>}
          <KV label="Account">{ac?.name ?? "—"}</KV>
          {fc.remarks && <KV label="Remarks">{fc.remarks}</KV>}
          <KV label="Received by">{fc.by}</KV>
        </CardContent>
      </Card>
    </>
  );
}

export default withGold(FclReceipt);
