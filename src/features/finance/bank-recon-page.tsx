"use client";

import * as React from "react";
import { Landmark, Undo2 } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { acctBal, accountOf } from "@/lib/engine";
import { recsOf, reconciledBalance, saveReconciliation, undoLastReconciliation, unclearedTxns } from "@/lib/domain/bank-recon";
import { dshort, dshow, inr2, num } from "@/lib/utils";
import type { BankRec, Txn } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader, StatCard } from "@/components/ui/page";

export function BankReconPage() {
  const db = useData();
  const banks = db.accounts.filter((a) => a.kind === "Bank" && a.active);
  const [accountId, setAccountId] = React.useState(banks[0]?.id ?? "");
  const [date, setDate] = React.useState(db.businessDate);
  const [balance, setBalance] = React.useState("");
  const [ticked, setTicked] = React.useState<string[]>([]);
  const acc = accountOf(db, accountId);

  const open = React.useMemo(() => unclearedTxns(db, accountId, date), [db, accountId, date]);
  const openIds = new Set(open.map((t) => t.id));
  const tickedNow = ticked.filter((id) => openIds.has(id));
  const reconciled = reconciledBalance(db, accountId, tickedNow);
  const stmt = balance === "" ? NaN : num(balance);
  const diff = Number.isFinite(stmt) ? stmt - reconciled : NaN;
  const book = acctBal(db, accountId, date);
  const history = recsOf(db, accountId);

  const toggle = (id: string) => setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const all = open.length > 0 && tickedNow.length === open.length;

  const save = () => {
    const rec = run(() => useDB.getState().update((d) => saveReconciliation(d, { accountId, statementDate: date, statementBalance: stmt, ticked: tickedNow })), "Reconciliation saved");
    if (rec) {
      setTicked([]);
      setBalance("");
    }
  };
  const undo = () => run(() => useDB.getState().update((d) => undoLastReconciliation(d, accountId)), "Last reconciliation undone");

  const columns: Column<Txn>[] = [
    {
      id: "tick", header: <input type="checkbox" aria-label="Tick all" checked={all} onChange={() => setTicked(all ? [] : open.map((t) => t.id))} className="size-4 accent-[var(--primary)]" />,
      noExport: true, sortable: false,
      cell: (r) => <input type="checkbox" aria-label={`Cleared: ${r.narration}`} checked={tickedNow.includes(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-[var(--primary)]" />,
    },
    { id: "date", header: "Date", accessor: (r) => r.date, cell: (r) => dshort(r.date), exportValue: (r) => dshort(r.date) },
    { id: "type", header: "Type", accessor: (r) => r.type },
    { id: "narr", header: "Narration", accessor: (r) => r.narration },
    { id: "dr", header: "Money in", align: "right", accessor: (r) => (r.dir === "in" ? r.amount : 0), cell: (r) => (r.dir === "in" ? inr2(r.amount) : "") },
    { id: "cr", header: "Money out", align: "right", accessor: (r) => (r.dir === "out" ? r.amount : 0), cell: (r) => (r.dir === "out" ? inr2(r.amount) : "") },
  ];
  const histCols: Column<BankRec>[] = [
    { id: "d", header: "Statement date", accessor: (r) => r.statementDate, cell: (r) => dshow(r.statementDate) },
    { id: "s", header: "Statement balance", align: "right", accessor: (r) => r.statementBalance, cell: (r) => inr2(r.statementBalance) },
    { id: "b", header: "Book balance then", align: "right", accessor: (r) => r.bookBalance, cell: (r) => inr2(r.bookBalance) },
    { id: "c", header: "Entries cleared", align: "right", accessor: (r) => r.cleared },
    { id: "by", header: "By", accessor: (r) => r.by },
  ];

  if (!banks.length) return (
    <>
      <PageHeader title="Bank reconciliation" description="Match the cash book with the bank statement." />
      <EmptyState icon={Landmark} title="No bank account" description="Add a bank account under Cash & Bank Accounts first." />
    </>
  );

  return (
    <>
      <PageHeader title="Bank reconciliation" description="Tick every entry that appears on the bank statement. When the cleared balance equals the statement balance, save." />
      <Card className="mb-4">
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-3">
          <Field label="Bank account"><Select value={accountId} onValueChange={(v) => { setAccountId(v); setTicked([]); }} options={banks.map((a) => ({ value: a.id, label: a.name }))} /></Field>
          <Field label="Statement date"><Input type="date" value={date} max={db.businessDate} onChange={(e) => { setDate(e.target.value); setTicked([]); }} /></Field>
          <Field label="Closing balance on statement (₹)"><Input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.00" /></Field>
        </CardContent>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Cash-book balance" value={inr2(book)} />
        <StatCard label="Cleared balance" value={inr2(reconciled)} />
        <StatCard label="Statement balance" value={Number.isFinite(stmt) ? inr2(stmt) : "–"} />
        <StatCard label="Difference" value={Number.isFinite(diff) ? inr2(diff) : "–"} />
      </div>

      <Card className="mb-4">
        <CardHeader
          title={`Not yet on a statement (${open.length})`}
          description={acc ? acc.name : undefined}
          actions={
            <div className="flex items-center gap-2">
              {Number.isFinite(diff) && <Badge tone={Math.abs(diff) < 0.005 ? "success" : "warning"}>{Math.abs(diff) < 0.005 ? "Balanced" : "Not balanced"}</Badge>}
              <Button onClick={save} disabled={!tickedNow.length || !Number.isFinite(diff) || Math.abs(diff) >= 0.005}>Save reconciliation</Button>
            </div>
          }
        />
        <CardContent>
          <DataTable columns={columns} rows={open} name="bank-reconciliation" getRowId={(r) => r.id} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Past reconciliations" actions={<Button variant="outline" size="sm" onClick={undo} disabled={!history.length}><Undo2 /> Undo last</Button>} />
        <CardContent>
          <DataTable columns={histCols} rows={history} name="reconciliation-history" getRowId={(r) => r.id} />
        </CardContent>
      </Card>
    </>
  );
}
