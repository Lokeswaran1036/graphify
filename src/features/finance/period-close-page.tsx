"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, Lock, LockOpen, TriangleAlert } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { canClose, closeChecks, closeLog, closePeriod, closedThrough, reopenPeriod } from "@/lib/domain/period-close";
import { addDays, dshow } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { PageHeader, StatCard } from "@/components/ui/page";
import type { CloseEntry } from "@/lib/types";

export function PeriodClosePage() {
  const db = useData();
  const closed = closedThrough(db);
  const allowed = canClose(db);
  const isAdmin = db.user.role === "Admin";
  const [through, setThrough] = React.useState(db.businessDate);
  const [note, setNote] = React.useState("");
  const [reopen, setReopen] = React.useState(false);
  const checks = React.useMemo(() => closeChecks(db, through), [db, through]);
  const blocked = checks.some((c) => c.blocking && !c.ok);
  const log = closeLog(db);
  const alreadyClosed = !!closed && through <= closed;

  const close = () => {
    const ok = run(() => useDB.getState().update((d) => (closePeriod(d, through, note), true)), `Books closed through ${dshow(through)}`);
    if (ok) setNote("");
  };

  const columns: Column<CloseEntry>[] = [
    { id: "at", header: "When", accessor: (r) => r.at, cell: (r) => new Date(r.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) },
    { id: "kind", header: "Action", accessor: (r) => r.kind, cell: (r) => <Badge tone={r.kind === "Close" ? "success" : "warning"}>{r.kind === "Close" ? "Closed" : "Reopened"}</Badge> },
    { id: "through", header: "Through", accessor: (r) => r.through, cell: (r) => (r.through ? dshow(r.through) : "Everything open") },
    { id: "by", header: "By", accessor: (r) => r.by },
    { id: "note", header: "Note", accessor: (r) => r.note },
  ];

  return (
    <>
      <PageHeader title="Day & period close" description="End the day or a period. Closed dates are locked: no receipt, payment, voucher or disbursement can be posted on them." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
        <StatCard label="Business date" value={dshow(db.businessDate)} />
        <StatCard label="Books closed through" value={closed ? dshow(closed) : "Nothing closed"} />
        <StatCard label="Open days" value={closed ? Math.max(0, Math.round((Date.parse(db.businessDate) - Date.parse(closed)) / 86400000)) : "All"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Close the books" description="Pick the last date to lock. Everything on or before it becomes read-only." />
          <CardContent className="grid gap-4">
            <Field label="Close through" hint={closed ? `Must be after ${dshow(closed)}.` : "Usually the previous day, or today at end of day."}>
              <Input type="date" value={through} max={db.businessDate} min={closed ? addDays(closed, 1) : undefined} onChange={(e) => setThrough(e.target.value)} />
            </Field>
            <ul className="grid gap-2">
              {checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2.5 rounded-xl border border-border p-3 text-sm">
                  {c.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : c.blocking ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.label}{!c.ok && c.blocking && <Badge tone="danger" className="ml-2">Blocks close</Badge>}</p>
                    <p className="text-xs text-muted-foreground">{c.detail}</p>
                  </div>
                  {!c.ok && c.href && <Link href={c.href} className="shrink-0 text-xs font-medium text-primary hover:underline">Open</Link>}
                </li>
              ))}
            </ul>
            <Field label="Note (optional)">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Month-end September" maxLength={120} />
            </Field>
            {!allowed && <p className="text-sm text-muted-foreground">Your role is not allowed to close the books.</p>}
            <Button onClick={close} disabled={!allowed || blocked || alreadyClosed}><Lock /> Close through {through ? dshow(through) : "…"}</Button>
            {alreadyClosed && <p className="text-xs text-muted-foreground">That date is already closed.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="What closing does" />
          <CardContent className="grid gap-3 text-sm text-muted-foreground">
            <p>After a close, any attempt to record a collection, voucher, transfer or disbursement dated on or before that day is refused with a clear message. Today and later days stay open.</p>
            <p>Mistakes in a closed period are fixed by reopening it. Only an Admin can reopen, and a reason is kept in the log below.</p>
            <Button variant="outline" onClick={() => setReopen(true)} disabled={!isAdmin || !closed}><LockOpen /> Reopen a period</Button>
            {!isAdmin && <p className="text-xs">Reopening is for Admins only.</p>}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Close and reopen log" />
        <CardContent>
          <DataTable columns={columns} rows={log} name="period-close-log" getRowId={(r) => r.id} />
        </CardContent>
      </Card>

      {reopen && <ReopenDialog closed={closed} onClose={() => setReopen(false)} />}
    </>
  );
}

function ReopenDialog({ closed, onClose }: { closed: string; onClose: () => void }) {
  const [to, setTo] = React.useState("");
  const [reason, setReason] = React.useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = run(() => useDB.getState().update((d) => (reopenPeriod(d, to, reason), true)), "Period reopened");
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Reopen a period</DialogTitle>
            <DialogDescription>Books are closed through {dshow(closed)}. Choose an earlier date to keep some of it closed, or leave it empty to open everything.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <Field label="Close through (earlier date)" hint="Empty = nothing stays closed.">
              <Input type="date" value={to} max={addDays(closed, -1)} onChange={(e) => setTo(e.target.value)} />
            </Field>
            <Field label="Reason" required>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} autoFocus placeholder="Why does it need to be opened?" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit"><LockOpen /> Reopen</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
