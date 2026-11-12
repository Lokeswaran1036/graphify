"use client";

import * as React from "react";
import { useData } from "@/lib/store";
import { acctBal, accountOf } from "@/lib/engine";
import { addDays, dshow, inr, inr2 } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import type { Txn } from "@/lib/types";

export function DayBookPage() {
  const db = useData();
  const [picked, setPicked] = React.useState<string>();
  const date = picked ?? db.businessDate;
  const tx = db.txns.filter((t) => t.date === date);
  const opening = db.accounts.reduce((a, x) => a + acctBal(db, x.id, addDays(date, -1)), 0);
  const tin = tx.filter((t) => t.dir === "in").reduce((a, t) => a + t.amount, 0);
  const tout = tx.filter((t) => t.dir === "out").reduce((a, t) => a + t.amount, 0);

  const columns: Column<Txn>[] = [
    { id: "type", header: "Type", accessor: (r) => r.type },
    { id: "account", header: "Account", accessor: (r) => accountOf(db, r.accountId)?.name ?? "—" },
    { id: "ref", header: "Reference", accessor: (r) => r.ref },
    { id: "narration", header: "Narration", accessor: (r) => r.narration },
    { id: "dr", header: "Receipt (Dr)", align: "right", accessor: (r) => (r.dir === "in" ? r.amount : 0), exportValue: (r) => (r.dir === "in" ? r.amount : ""), cell: (r) => (r.dir === "in" ? <span className="text-success">{inr2(r.amount)}</span> : null) },
    { id: "cr", header: "Payment (Cr)", align: "right", accessor: (r) => (r.dir === "out" ? r.amount : 0), exportValue: (r) => (r.dir === "out" ? r.amount : ""), cell: (r) => (r.dir === "out" ? <span className="text-danger">{inr2(r.amount)}</span> : null) },
  ];

  return (
    <>
      <PageHeader
        title="Day Book"
        description={`Every transaction posted on ${dshow(date)}.`}
        actions={<Input type="date" value={date} onChange={(e) => e.target.value && setPicked(e.target.value)} aria-label="Day" className="w-44" />}
      />
      <Grid cols={4} className="mb-4">
        <StatCard label="Opening" value={inr(opening)} />
        <StatCard label="Receipts" tone="success" value={inr(tin)} />
        <StatCard label="Payments" tone="danger" value={inr(tout)} />
        <StatCard label="Closing" value={inr(opening + tin - tout)} />
      </Grid>
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={tx} name={`daybook-${date}`} getRowId={(r) => r.id} />
        </CardContent>
      </Card>
    </>
  );
}
