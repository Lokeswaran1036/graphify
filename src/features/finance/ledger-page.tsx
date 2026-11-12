"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useData } from "@/lib/store";
import { acctBal, accountOf } from "@/lib/engine";
import { addDays, dshort, inr2 } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import type { Txn } from "@/lib/types";

type Row = Txn & { bal: number };

export function LedgerPage() {
  const db = useData();
  const param = useSearchParams().get("a");
  const [f, setF] = React.useState<{ a?: string; from?: string; to?: string; dir: string; type: string }>({ dir: "", type: "" });
  const wanted = f.a ?? param ?? "";
  const accountId = accountOf(db, wanted) ? wanted : (db.accounts[0]?.id ?? "");
  const from = f.from ?? db.businessDate.slice(0, 8) + "01";
  const to = f.to ?? db.businessDate;
  const acc = accountOf(db, accountId);

  const opening = acctBal(db, accountId, addDays(from, -1));
  const tx = db.txns.filter((t) => t.accountId === accountId && t.date >= from && t.date <= to).sort((x, y) => x.date.localeCompare(y.date));
  const all = tx.reduce<Row[]>((acc, t) => {
    const prev = acc.length ? acc[acc.length - 1].bal : opening;
    acc.push({ ...t, bal: prev + (t.dir === "in" ? t.amount : -t.amount) });
    return acc;
  }, []);
  const rows = all.filter((t) => (!f.dir || t.dir === f.dir) && (!f.type || t.type === f.type));
  const tin = tx.filter((t) => t.dir === "in").reduce((x, t) => x + t.amount, 0);
  const tout = tx.filter((t) => t.dir === "out").reduce((x, t) => x + t.amount, 0);
  const types = [...new Set(db.txns.map((t) => t.type))];

  const columns: Column<Row>[] = [
    { id: "date", header: "Date", accessor: (r) => r.date, exportValue: (r) => dshort(r.date), cell: (r) => dshort(r.date) },
    { id: "type", header: "Type", accessor: (r) => r.type },
    { id: "ref", header: "Ref", accessor: (r) => r.ref },
    { id: "narration", header: "Narration", accessor: (r) => r.narration },
    { id: "in", header: "In", align: "right", accessor: (r) => (r.dir === "in" ? r.amount : 0), exportValue: (r) => (r.dir === "in" ? r.amount : ""), cell: (r) => (r.dir === "in" ? <span className="text-success">{inr2(r.amount)}</span> : null) },
    { id: "out", header: "Out", align: "right", accessor: (r) => (r.dir === "out" ? r.amount : 0), exportValue: (r) => (r.dir === "out" ? r.amount : ""), cell: (r) => (r.dir === "out" ? <span className="text-danger">{inr2(r.amount)}</span> : null) },
    { id: "bal", header: "Balance", align: "right", accessor: (r) => r.bal, cell: (r) => <span className="font-semibold">{inr2(r.bal)}</span> },
  ];

  if (!db.accounts.length) return <EmptyState title="No accounts yet" description="Create a cash or bank account to see its statement." />;

  return (
    <>
      <PageHeader title="Account Transactions" description="Account statement with running balance." backHref="/accounts" />
      <Card className="mb-4">
        <CardHeader title={`Account Statement — ${acc?.name ?? ""}`} />
        <CardContent className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          <Field label="Account" className="col-span-2 lg:col-span-1"><Select value={accountId} onValueChange={(v) => setF({ ...f, a: v })} options={db.accounts.map((a) => ({ value: a.id, label: a.name }))} /></Field>
          <Field label="From"><Input type="date" value={from} onChange={(e) => e.target.value && setF({ ...f, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(e) => e.target.value && setF({ ...f, to: e.target.value })} /></Field>
          <Field label="Direction"><Select value={f.dir} onValueChange={(v) => setF({ ...f, dir: v })} placeholder="All" options={[{ value: "in", label: "In" }, { value: "out", label: "Out" }]} /></Field>
          <Field label="Type"><Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })} placeholder="All types" options={types.map((t) => ({ value: t, label: t }))} /></Field>
        </CardContent>
      </Card>
      <Grid cols={4} className="mb-4">
        <StatCard label="Opening balance" value={inr2(opening)} />
        <StatCard label="Total in" tone="success" value={inr2(tin)} />
        <StatCard label="Total out" tone="danger" value={inr2(tout)} />
        <StatCard label="Closing balance" value={inr2(opening + tin - tout)} sub={`${tx.length} transactions`} />
      </Grid>
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={rows} name={`ledger-${acc?.name ?? "account"}`} getRowId={(r) => r.id} />
        </CardContent>
      </Card>
    </>
  );
}
