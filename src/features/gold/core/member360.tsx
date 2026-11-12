"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { branchName, memberOf } from "@/lib/engine";
import { dshort, inr } from "@/lib/utils";
import { printReceipt } from "../lib/docs";
import { dues, gold, itemsWeight, outP } from "../lib/engine";
import { useGoldDB } from "../lib/use-gold";
import { payColumns } from "../registers/pay-columns";
import { GoldLoading, LoanStatusBadge, NotFound } from "./shared";

export function Member360Page() {
  const db = useGoldDB();
  const { id } = useParams<{ id: string }>();
  if (!db) return <GoldLoading />;
  const m = memberOf(db, id);
  if (!m) return <NotFound what="Member" href="/gold/loans" label="Back to loan book" />;
  const g = gold(db);
  const ls = g.loans.filter((l) => l.memberId === id).sort((a, b) => b.date.localeCompare(a.date));
  const act = ls.filter((l) => l.status === "Active");
  const out = act.reduce((a, l) => a + outP(l), 0);
  const intDue = act.reduce((a, l) => a + dues(db, l).I, 0);
  const pays = g.payments.filter((p) => p.memberId === id).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <PageHeader
        title={m.name}
        titleMuted="gold customer 360."
        backHref="/gold/loans"
        description={`${m.code} · ${m.mobile} · ${branchName(db, m.branchId)}`}
        meta={<><Badge tone={m.kyc === "Verified" ? "success" : "warning"}>KYC {m.kyc || "Pending"}</Badge><Badge tone={act.length ? "primary" : "neutral"}>{act.length ? "Active borrower" : "No active loans"}</Badge></>}
        actions={
          <>
            {act.length > 0 && <Button asChild variant="destructive"><Link href={`/gold/foreclosure/${id}`}>Foreclose loans</Link></Button>}
            <Button asChild><Link href={`/gold/loans/new?m=${id}`}><Plus /> Gold loan</Link></Button>
            <Button asChild variant="outline"><Link href={`/members/${id}`}>Member profile</Link></Button>
          </>
        }
      />
      <Grid cols={4} className="mb-4">
        <StatCard label="Active gold loans" value={act.length} sub={`of ${ls.length} lifetime`} />
        <StatCard label="Outstanding" value={inr(out)} />
        <StatCard label="Interest due" value={inr(intDue)} />
        <StatCard label="Gold held" value={`${itemsWeight(act.flatMap((l) => l.items)).toFixed(3)} g`} sub={`Lifetime ${itemsWeight(ls.flatMap((l) => l.items)).toFixed(3)} g`} />
      </Grid>
      <Card className="mb-4">
        <CardHeader eyebrow="Book" index="01" title="Loans (gold)" />
        <CardContent className="overflow-x-auto">
          {ls.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No gold loans yet.</p> : (
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="eyebrow text-left"><th className="pb-2">Loan</th><th>Date</th><th className="text-right">Amount</th><th className="text-right">Outstanding</th><th className="text-right">Gold (g)</th><th>Status</th><th /></tr></thead>
              <tbody className="tabular">
                {ls.map((l) => (
                  <tr key={l.id} className="border-t border-border">
                    <td className="py-2"><Link href={`/gold/loans/${l.id}`} className="text-primary hover:underline">{l.no}</Link></td><td>{dshort(l.date)}</td><td className="text-right">{inr(l.amount)}</td><td className="text-right">{inr(outP(l))}</td><td className="text-right">{itemsWeight(l.items).toFixed(3)}</td><td><LoanStatusBadge loan={l} /></td>
                    <td className="space-x-1.5 text-right">{l.status === "Active" && <><Button asChild size="sm" variant="outline"><Link href={`/gold/loans/${l.id}/pay`}>Collect</Link></Button><Button asChild size="sm" variant="ghost"><Link href={`/gold/loans/${l.id}/pay?t=full`}>Close</Link></Button></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader eyebrow="Receipts" index="02" title="Payments" />
        <CardContent><DataTable columns={payColumns(db, { onPrint: (p) => printReceipt(db, p) })} rows={pays} name="member-gold-payments" searchable={false} getRowId={(p) => p.id} /></CardContent>
      </Card>
    </>
  );
}
