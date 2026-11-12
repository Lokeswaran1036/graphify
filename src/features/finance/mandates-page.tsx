"use client";

import * as React from "react";
import { toast } from "sonner";
import { Ban, CheckCircle2, MoreHorizontal, Plus, Send, XCircle } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { memberName } from "@/lib/engine";
import { activateMandate, cancelMandate, mandatesOf, presentDue, presentationsOf, registerMandate, settlePresentation } from "@/lib/domain/mandates";
import { submitForm } from "@/lib/domain/form-errors";
import { dshort, dshow, inr, num } from "@/lib/utils";
import type { Mandate, MandatePresentation } from "@/lib/types";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { PageHeader, StatCard } from "@/components/ui/page";

const TONE: Record<string, Tone> = { Registered: "info", Active: "success", Suspended: "warning", Cancelled: "neutral", Pending: "warning", Success: "success", Failed: "danger" };

export function MandatesPage() {
  const db = useData();
  const mandates = mandatesOf(db);
  const pres = presentationsOf(db);
  const [register, setRegister] = React.useState(false);
  const [cancel, setCancel] = React.useState<Mandate | null>(null);
  const [settle, setSettle] = React.useState<{ p: MandatePresentation; ok: boolean } | null>(null);
  const loanNo = (id: string) => db.loans.find((l) => l.id === id)?.no ?? "–";
  const mandateOf = (id: string) => mandates.find((m) => m.id === id);

  const present = () => {
    const n = run(() => useDB.getState().update((d) => presentDue(d, d.businessDate)));
    if (n === undefined) return;
    if (n === 0) toast.info("Nothing is due today on an active mandate");
    else toast.success(`${n} debit${n === 1 ? "" : "s"} ready to send to the bank`);
  };

  const mCols: Column<Mandate>[] = [
    { id: "no", header: "Mandate", accessor: (r) => r.no },
    { id: "m", header: "Member", accessor: (r) => memberName(db, r.memberId) },
    { id: "l", header: "Loan", accessor: (r) => loanNo(r.loanId) },
    { id: "b", header: "Bank", accessor: (r) => r.bankName, cell: (r) => `${r.bankName} ••${r.accLast4}`, exportValue: (r) => `${r.bankName} ${r.accLast4}` },
    { id: "i", header: "IFSC", accessor: (r) => r.ifsc },
    { id: "max", header: "Max per debit", align: "right", accessor: (r) => r.maxAmount, cell: (r) => inr(r.maxAmount) },
    { id: "p", header: "Period", accessor: (r) => r.startDate, cell: (r) => `${dshort(r.startDate)} to ${dshort(r.endDate)}`, exportValue: (r) => `${dshort(r.startDate)} to ${dshort(r.endDate)}` },
    { id: "bo", header: "Returns", align: "right", accessor: (r) => r.bounces },
    { id: "s", header: "Status", accessor: (r) => r.status, cell: (r) => <Badge tone={TONE[r.status]}>{r.status}</Badge> },
    {
      id: "act", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) =>
        r.status === "Cancelled" ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.no}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {(r.status === "Registered" || r.status === "Suspended") && (
                <DropdownMenuItem onSelect={() => run(() => useDB.getState().update((d) => activateMandate(d, r.id)), "Mandate active")}><CheckCircle2 /> {r.status === "Suspended" ? "Re-activate" : "Bank accepted: activate"}</DropdownMenuItem>
              )}
              <DropdownMenuItem danger onSelect={() => setCancel(r)}><Ban /> Cancel mandate</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];
  const pCols: Column<MandatePresentation>[] = [
    { id: "d", header: "Due", accessor: (r) => r.due, cell: (r) => dshort(r.due), exportValue: (r) => dshort(r.due) },
    { id: "m", header: "Mandate", accessor: (r) => mandateOf(r.mandateId)?.no ?? "" },
    { id: "mem", header: "Member", accessor: (r) => memberName(db, mandateOf(r.mandateId)?.memberId ?? "") },
    { id: "l", header: "Loan", accessor: (r) => loanNo(r.loanId) },
    { id: "a", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "s", header: "Status", accessor: (r) => r.status, cell: (r) => <Badge tone={TONE[r.status]}>{r.status}</Badge> },
    { id: "n", header: "Receipt / reason", accessor: (r) => r.receipt ?? r.reason ?? "" },
    {
      id: "act", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) =>
        r.status === "Pending" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setSettle({ p: r, ok: true })}><CheckCircle2 /> Paid</Button>
            <Button size="sm" variant="ghost" onClick={() => setSettle({ p: r, ok: false })}><XCircle className="text-danger" /> Returned</Button>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="E-Mandate"
        description="Standing bank debits for EMIs. Register a mandate, send the day's debits to the bank, then record which were paid or returned."
        actions={<div className="flex gap-2"><Button variant="outline" onClick={present}><Send /> Create today&apos;s debits</Button><Button onClick={() => setRegister(true)}><Plus /> Register mandate</Button></div>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Active mandates" value={mandates.filter((m) => m.status === "Active").length} />
        <StatCard label="Awaiting bank" value={mandates.filter((m) => m.status === "Registered").length} />
        <StatCard label="Debits pending" value={pres.filter((p) => p.status === "Pending").length} />
        <StatCard label="Collected by mandate" value={inr(pres.filter((p) => p.status === "Success").reduce((a, p) => a + p.amount, 0))} />
      </div>
      <Card className="mb-4">
        <CardHeader title="Debits" description="Export the pending list for the bank, then mark each line when the settlement file arrives." />
        <CardContent><DataTable columns={pCols} rows={[...pres].sort((a, b) => b.presentedOn.localeCompare(a.presentedOn))} name="mandate-debits" getRowId={(r) => r.id} /></CardContent>
      </Card>
      <Card>
        <CardHeader title="Mandate register" />
        <CardContent><DataTable columns={mCols} rows={mandates} name="mandates" getRowId={(r) => r.id} /></CardContent>
      </Card>
      {register && <RegisterDialog onClose={() => setRegister(false)} />}
      {cancel && <CancelDialog m={cancel} onClose={() => setCancel(null)} />}
      {settle && <SettleDialog p={settle.p} ok={settle.ok} onClose={() => setSettle(null)} />}
    </>
  );
}

function RegisterDialog({ onClose }: { onClose: () => void }) {
  const db = useData();
  const loans = db.loans.filter((l) => l.status === "Active" && !mandatesOf(db).some((m) => m.loanId === l.id && m.status !== "Cancelled"));
  const [f, setF] = React.useState({ loanId: loans[0]?.id ?? "", bankName: "", accNo: "", ifsc: "", maxAmount: "", startDate: db.businessDate, endDate: "" });
  const [, setErrors] = React.useState({});
  const loan = db.loans.find((l) => l.id === f.loanId);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const lastDue = loan?.schedule[loan.schedule.length - 1]?.due ?? "";
  const pick = (id: string) => {
    const l = db.loans.find((x) => x.id === id);
    setF((p) => ({ ...p, loanId: id, maxAmount: l ? String(l.emi * 2) : "", endDate: l?.schedule[l.schedule.length - 1]?.due ?? "" }));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (registerMandate(d, { ...f, maxAmount: num(f.maxAmount), endDate: f.endDate || lastDue }), true)), setErrors, "Mandate registered");
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Register e-mandate</DialogTitle>
            <DialogDescription>Only the last four digits of the account number are kept in the app.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Loan" required className="sm:col-span-2">
              <Select value={f.loanId} onValueChange={pick} placeholder="Select loan" options={loans.map((l) => ({ value: l.id, label: `${l.no} · ${memberName(db, l.memberId)} · EMI ${inr(l.emi)}` }))} />
            </Field>
            <Field label="Bank name" required><Input value={f.bankName} onChange={set("bankName")} /></Field>
            <Field label="IFSC" required><Input value={f.ifsc} onChange={set("ifsc")} autoCapitalize="characters" placeholder="SBIN0001234" /></Field>
            <Field label="Account number" required><Input inputMode="numeric" value={f.accNo} onChange={set("accNo")} autoComplete="off" /></Field>
            <Field label="Maximum per debit (₹)" required hint={loan ? `At least one EMI: ${inr(loan.emi)}` : undefined}><Input inputMode="decimal" value={f.maxAmount} onChange={set("maxAmount")} /></Field>
            <Field label="Start date" required><Input type="date" value={f.startDate} onChange={set("startDate")} /></Field>
            <Field label="End date" required hint={lastDue ? `Last EMI: ${dshow(lastDue)}` : undefined}><Input type="date" value={f.endDate || lastDue} onChange={set("endDate")} /></Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!loans.length}>Register</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ m, onClose }: { m: Mandate; onClose: () => void }) {
  const [reason, setReason] = React.useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (run(() => useDB.getState().update((d) => (cancelMandate(d, m.id, reason), true)), "Mandate cancelled")) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>Cancel {m.no}</DialogTitle><DialogDescription>Pending debits on this mandate are dropped.</DialogDescription></DialogHeader>
          <DialogBody><Field label="Reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></Field></DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Keep</Button><Button type="submit" variant="destructive">Cancel mandate</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SettleDialog({ p, ok, onClose }: { p: MandatePresentation; ok: boolean; onClose: () => void }) {
  const db = useData();
  const banks = db.accounts.filter((a) => a.kind === "Bank" && a.active);
  const [accountId, setAccountId] = React.useState(banks.find((a) => a.isDefault)?.id ?? banks[0]?.id ?? "");
  const [reason, setReason] = React.useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (run(() => useDB.getState().update((d) => (settlePresentation(d, p.id, { success: ok, accountId, reason }), true)), ok ? "Receipt recorded" : "Marked as returned")) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{ok ? "Debit paid" : "Debit returned"}: {inr(p.amount)}</DialogTitle>
            <DialogDescription>{ok ? "An EMI receipt is created and the money is added to the bank account." : "Three returns in a row suspend the mandate."}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {ok ? (
              <Field label="Money arrived in" required><Select value={accountId} onValueChange={setAccountId} options={banks.map((a) => ({ value: a.id, label: a.name }))} /></Field>
            ) : (
              <Field label="Bank return reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Insufficient funds" autoFocus /></Field>
            )}
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Back</Button><Button type="submit">{ok ? "Record receipt" : "Mark returned"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
