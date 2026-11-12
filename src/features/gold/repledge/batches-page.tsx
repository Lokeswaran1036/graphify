"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import type { DB } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { dshort, inr } from "@/lib/utils";
import { gold, itemsWeight, loanById } from "../lib/engine";
import { GoldStatusBadge, fx, sumK, withGold } from "../registers/bits";
import type { GoldBatch } from "../lib/types";
import { batchAccrued } from "./lib";

function Batches({ db }: { db: DB }) {
  const g = gold(db);
  const act = g.batches.filter((b) => b.status === "Active");
  const goldG = sumK(act, (b) => b.loanIds.reduce((x, id) => x + itemsWeight(loanById(db, id)?.items ?? []), 0));
  return (
    <>
      <PageHeader
        title="Repledge Batches" description="Gold repledged to banks for funding."
        actions={<Button asChild><Link href="/gold/batches/new"><Plus /> New repledge batch</Link></Button>}
      />
      <Grid cols={4} className="mb-4">
        <StatCard label="Active batches" value={act.length} />
        <StatCard label="Bank borrowing" value={inr(sumK(act, "disbursed"))} />
        <StatCard label="Gold with bank" value={`${fx(goldG)} g`} />
        <StatCard label="Accrued bank interest" value={inr(sumK(act, (b) => batchAccrued(b, db.businessDate)))} />
      </Grid>
      <DataTable<GoldBatch>
        name="repledge-batches" rows={g.batches.slice().reverse()} getRowId={(b) => b.id} searchPlaceholder="Search batches, banks…"
        empty={<p className="px-6 py-12 text-center text-sm text-muted-foreground">No repledge batches yet. Create one to fund gold loans from a bank.</p>}
        columns={[
          { id: "no", header: "Batch No", accessor: (b) => b.no, cell: (b) => <Link className="font-medium text-primary hover:underline" href={`/gold/batches/${b.id}`}>{b.no}</Link> },
          { id: "bank", header: "Bank", accessor: (b) => b.bankName + (b.bankBranch ? ` · ${b.bankBranch}` : "") },
          { id: "date", header: "Date", accessor: (b) => b.date, exportValue: (b) => dshort(b.date), cell: (b) => dshort(b.date) },
          { id: "loans", header: "Loans", align: "right", accessor: (b) => b.loanIds.length },
          { id: "amt", header: "Repledge amt", align: "right", accessor: (b) => b.amount, cell: (b) => inr(b.amount) },
          { id: "disb", header: "Disbursed", align: "right", accessor: (b) => b.disbursed, cell: (b) => (b.disbursed ? inr(b.disbursed) : "—") },
          { id: "rate", header: "Rate", align: "right", accessor: (b) => b.rate, exportValue: (b) => `${Number(b.rate).toFixed(2)}% p.m.`, cell: (b) => `${Number(b.rate).toFixed(2)}% p.m.` },
          { id: "due", header: "Due", accessor: (b) => b.due, exportValue: (b) => dshort(b.due), cell: (b) => dshort(b.due) },
          { id: "status", header: "Status", accessor: (b) => b.status, cell: (b) => <GoldStatusBadge status={b.status} /> },
          { id: "act", header: "", noExport: true, align: "right", cell: (b) => <Button asChild variant="outline" size="sm"><Link href={`/gold/batches/${b.id}`}>View</Link></Button> },
        ]}
      />
    </>
  );
}

export default withGold(Batches);
