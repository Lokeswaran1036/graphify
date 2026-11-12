"use client";

import * as React from "react";
import Link from "next/link";
import { Eye, Layers, Printer } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { groupName, loanOf, memberName, staffName, branchName } from "@/lib/engine";
import { batchesOf } from "@/lib/domain/collection-batches";
import { printDocument } from "@/lib/print";
import type { CollectionBatch } from "@/lib/types";
import { dshow, inr, inr2, pct } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { sumBy } from "../lib/calc";
import { receiptsHtml } from "../lib/documents";

const eff = (b: CollectionBatch) => (b.expected > 0 ? (b.collected / b.expected) * 100 : 0);

/** Every saved collection run (regular or overdue), per agent, with its receipts. */
export default function BatchesPage() {
  const db = useData();
  const [br, setBr] = React.useState("");
  const [ag, setAg] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [view, setView] = React.useState<CollectionBatch | null>(null);

  const all = batchesOf(db);
  const rows = React.useMemo(
    () => all.filter((b) => (!br || b.branchId === br) && (!ag || b.agentId === ag) && (!from || b.date >= from) && (!to || b.date <= to)).sort((a, b) => (a.at < b.at ? 1 : -1)),
    [all, br, ag, from, to],
  );

  const columns: Column<CollectionBatch>[] = [
    { id: "no", header: "Batch no", accessor: (b) => b.no, cell: (b) => <span className="font-mono text-[13px] font-medium">{b.no}</span> },
    { id: "date", header: "Date", accessor: (b) => b.date, cell: (b) => dshow(b.date) },
    { id: "kind", header: "Type", accessor: (b) => b.kind, cell: (b) => <Badge tone={b.kind === "Overdue" ? "danger" : "primary"}>{b.kind}</Badge> },
    { id: "agent", header: "Agent", accessor: (b) => staffName(db, b.agentId) },
    { id: "group", header: "Group", accessor: (b) => b.groupIds.map((g) => groupName(db, g)).join(", "), cell: (b) => (b.groupIds.length ? b.groupIds.map((g) => groupName(db, g)).join(", ") : "—") },
    { id: "exp", header: "Expected", align: "right", accessor: (b) => b.expected, cell: (b) => inr(b.expected) },
    { id: "col", header: "Collected", align: "right", accessor: (b) => b.collected, cell: (b) => inr(b.collected) },
    { id: "eff", header: "Efficiency", align: "right", accessor: (b) => Math.round(eff(b) * 10) / 10, cell: (b) => <span className={eff(b) >= 90 ? "text-success" : eff(b) < 70 ? "text-danger" : ""}>{pct(eff(b))}</span> },
    { id: "n", header: "Entries", align: "right", accessor: (b) => b.entries },
    { id: "status", header: "Status", accessor: (b) => b.status, cell: (b) => <Badge tone="success">{b.status}</Badge> },
    {
      id: "act", header: "", noExport: true, sortable: false, align: "right",
      cell: (b) => <Button size="sm" variant="outline" onClick={() => setView(b)}><Eye /> View</Button>,
    },
  ];

  const expected = sumBy(rows, (b) => b.expected);
  const collected = sumBy(rows, (b) => b.collected);

  return (
    <>
      <PageHeader title="Field collections" description="Every saved collection run, per agent: what was expected, what came in, and the receipts behind it." backHref="/collection" />

      <Grid cols={4} className="mb-4">
        <StatCard label="Batches" value={rows.length} icon={Layers} />
        <StatCard label="Expected" value={inr(expected)} />
        <StatCard label="Collected" value={inr(collected)} tone="success" />
        <StatCard label="Efficiency" value={pct(expected ? (collected / expected) * 100 : 0)} tone={expected && collected / expected < 0.7 ? "danger" : "default"} />
      </Grid>

      <Card className="mb-4">
        <CardContent className="grid grid-cols-2 gap-3 pt-4 md:grid-cols-4">
          <Field label="Branch"><Select value={br} onValueChange={setBr} placeholder="All branches" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
          <Field label="Agent"><Select value={ag} onValueChange={setAg} placeholder="All agents" options={db.staff.map((s) => ({ value: s.id, label: s.name }))} /></Field>
          <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </CardContent>
      </Card>

      {all.length === 0 ? (
        <Card>
          <EmptyState icon={Layers} title="No collection batches yet" description="Each time you save Regular or Overdue collection entry, a batch is recorded here with its receipts." action={<Button asChild variant="outline"><Link href="/collection">Go to collection entry</Link></Button>} />
        </Card>
      ) : (
        <DataTable name="collection-batches" columns={columns} rows={rows} getRowId={(b) => b.id} onRowClick={setView} />
      )}

      {view && <BatchDialog batch={view} onClose={() => setView(null)} />}
    </>
  );
}

function BatchDialog({ batch, onClose }: { batch: CollectionBatch; onClose: () => void }) {
  const db = useData();
  const pays = db.payments.filter((p) => batch.payIds.includes(p.id));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Batch {batch.no}</DialogTitle>
          <DialogDescription>
            {batch.kind} collection · {dshow(batch.date)} · {staffName(db, batch.agentId)} · {branchName(db, batch.branchId)} · saved by {batch.by}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-muted/50 p-2"><p className="text-muted-foreground">Expected</p><p className="tabular text-sm font-semibold">{inr(batch.expected)}</p></div>
            <div className="rounded-xl bg-muted/50 p-2"><p className="text-muted-foreground">Collected</p><p className="tabular text-sm font-semibold text-success">{inr2(batch.collected)}</p></div>
            <div className="rounded-xl bg-muted/50 p-2"><p className="text-muted-foreground">Efficiency</p><p className="tabular text-sm font-semibold">{pct(eff(batch))}</p></div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="tabular w-full min-w-[480px] text-sm">
              <thead>
                <tr className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2">Receipt</th><th className="px-3 py-2">Member</th><th className="px-3 py-2">Loan</th><th className="px-3 py-2 text-right">Principal</th><th className="px-3 py-2 text-right">Interest</th><th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {pays.map((p) => (
                  <tr key={p.id} className="border-t border-border/70">
                    <td className="px-3 py-2 font-mono text-[12.5px]">{p.receipt}</td>
                    <td className="px-3 py-2">{memberName(db, p.memberId)}</td>
                    <td className="px-3 py-2">{loanOf(db, p.loanId)?.no ?? "—"}</td>
                    <td className="px-3 py-2 text-right">{inr(p.principal)}</td>
                    <td className="px-3 py-2 text-right">{inr(p.interest)}</td>
                    <td className="px-3 py-2 text-right font-semibold">{inr2(p.total)}</td>
                  </tr>
                ))}
                {!pays.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">These receipts are no longer on record.</td></tr>}
              </tbody>
            </table>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={() => (pays.length ? printDocument(db, `Receipts — ${batch.no}`, receiptsHtml(db, pays)) : toast.warning("No receipts to print"))}><Printer /> Print receipts</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
