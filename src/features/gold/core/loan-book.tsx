"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Gem, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { branchName, memberOf } from "@/lib/engine";
import { dshort, inr, num } from "@/lib/utils";
import { activeBatchOf, dues, gold, itemsWeight, outP, totalLoanAmt } from "../lib/engine";
import type { GoldLoan } from "../lib/types";
import { useGoldDB } from "../lib/use-gold";
import { GoldLoading, LoanStatusBadge } from "./shared";

export function LoanBookPage() {
  const db = useGoldDB();
  const router = useRouter();
  const [st, setSt] = React.useState("");
  const [br, setBr] = React.useState("");
  const [np, setNp] = React.useState(false);
  if (!db) return <GoldLoading />;

  const all = gold(db).loans;
  const rows = all
    .filter((l) => (!st || l.status === st) && (!br || l.branchId === br) && (!np || l.items.some((i) => !i.photo)))
    .sort((a, b) => b.no.localeCompare(a.no));
  const mem = (l: GoldLoan) => memberOf(db, l.memberId);

  const cols: Column<GoldLoan>[] = [
    { id: "no", header: "Loan no", accessor: (r) => r.no, sortable: true, cell: (r) => <Link href={`/gold/loans/${r.id}`} className="font-medium text-primary hover:underline" onClick={(e) => e.stopPropagation()}>{r.no}</Link> },
    { id: "member", header: "Member", accessor: (r) => mem(r)?.name ?? "", sortable: true, cell: (r) => <Link href={`/gold/member/${r.memberId}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{mem(r)?.name ?? "—"}</Link> },
    { id: "mobile", header: "Mobile", accessor: (r) => mem(r)?.mobile ?? "" },
    { id: "branch", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
    { id: "items", header: "Items", accessor: (r) => r.items.map((i) => `${i.type.split(" ")[0]} ${i.net.toFixed(3)}g`).join(", ") },
    { id: "wt", header: "Weight", align: "right", accessor: (r) => itemsWeight(r.items), sortable: true, cell: (r) => `${itemsWeight(r.items).toFixed(2)} g` },
    { id: "amt", header: "Loan amt", align: "right", accessor: (r) => totalLoanAmt(r), sortable: true, cell: (r) => inr(totalLoanAmt(r)) },
    { id: "out", header: "Outstanding", align: "right", accessor: (r) => outP(r), sortable: true, cell: (r) => <span className={r.status === "Active" ? "font-medium" : "text-muted-foreground"}>{inr(outP(r))}</span> },
    { id: "rate", header: "Rate", align: "right", accessor: (r) => r.rate, cell: (r) => `${num(r.rate).toFixed(2)}%` },
    { id: "date", header: "Loan date", accessor: (r) => r.date, sortable: true, cell: (r) => dshort(r.date) },
    { id: "due", header: "Due date", accessor: (r) => r.due, sortable: true, cell: (r) => dshort(r.due) },
    { id: "status", header: "Status", accessor: (r) => r.status, cell: (r) => <LoanStatusBadge loan={r} repledged={!!activeBatchOf(db, r)} /> },
  ];

  return (
    <>
      <PageHeader title="Gold loan book" description={`${rows.length} of ${all.length} loans`} actions={<Button asChild><Link href="/gold/loans/new"><Plus /> New loan</Link></Button>} />
      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={cols}
            rows={rows}
            name="gold-loan-register"
            searchPlaceholder="Search loan, member, mobile…"
            getRowId={(r) => r.id}
            onRowClick={(r) => router.push(`/gold/loans/${r.id}`)}
            rowClassName={(r) => (r.status === "Active" && dues(db, r).odNow ? "bg-danger-soft/60" : undefined)}
            toolbar={
              <div className="flex flex-wrap items-center gap-3">
                <Select aria-label="Status" className="w-36" value={st} onValueChange={setSt} placeholder="All status" options={["Active", "Closed", "Auctioned"].map((v) => ({ value: v, label: v }))} />
                <Select aria-label="Branch" className="w-44" value={br} onValueChange={setBr} placeholder="All branches" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} />
                <CheckboxField checked={np} onCheckedChange={(c) => setNp(c === true)} label="Item photo missing" />
                {np && <Badge tone="warning">Filtered</Badge>}
              </div>
            }
            empty={<EmptyState icon={Gem} title="No gold loans found" description="Change the filters or create a new loan." action={<Button asChild><Link href="/gold/loans/new">New loan</Link></Button>} />}
          />
        </CardContent>
      </Card>
    </>
  );
}
