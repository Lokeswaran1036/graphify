"use client";

import * as React from "react";
import { HandCoins, MoreHorizontal, PiggyBank, Plus, XCircle } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { branchName, memberName } from "@/lib/engine";
import { collectRdInstalment, closeDeposit, depositsOf, fdMaturity, liability, openDeposit, payoutOn, rdDueCount, rdMaturity } from "@/lib/domain/deposits";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { dshort, dshow, inr, num } from "@/lib/utils";
import type { Deposit } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { PageHeader, StatCard } from "@/components/ui/page";

export function DepositsPage() {
  const db = useData();
  const rows = depositsOf(db);
  const [openFor, setOpenFor] = React.useState<"FD" | "RD" | null>(null);
  const [closing, setClosing] = React.useState<Deposit | null>(null);
  const live = rows.filter((r) => r.status === "Active");
  const owed = live.reduce((a, r) => a + liability(r, db.businessDate), 0);
  const today = db.businessDate;
  const accountId = (r: Deposit) => (db.accounts.find((a) => a.id === r.accountId && a.active) ?? db.accounts.find((a) => a.active))?.id ?? r.accountId;

  const columns: Column<Deposit>[] = [
    { id: "no", header: "Deposit", accessor: (r) => r.no },
    { id: "kind", header: "Type", accessor: (r) => r.kind, cell: (r) => <Badge tone={r.kind === "FD" ? "primary" : "info"}>{r.kind}</Badge> },
    { id: "m", header: "Member", accessor: (r) => memberName(db, r.memberId) },
    { id: "b", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
    { id: "a", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => (r.kind === "FD" ? inr(r.amount) : `${inr(r.amount)} / month`), exportValue: (r) => r.amount },
    { id: "r", header: "Rate", align: "right", accessor: (r) => r.rate, cell: (r) => `${r.rate}%` },
    { id: "s", header: "Start", accessor: (r) => r.startDate, cell: (r) => dshort(r.startDate), exportValue: (r) => dshort(r.startDate) },
    { id: "mat", header: "Maturity", accessor: (r) => r.maturityDate, cell: (r) => dshort(r.maturityDate), exportValue: (r) => dshort(r.maturityDate) },
    { id: "mv", header: "Maturity value", align: "right", accessor: (r) => r.maturityValue, cell: (r) => inr(r.maturityValue) },
    {
      id: "prog", header: "Instalments", align: "right", accessor: (r) => (r.kind === "RD" ? r.paid.length : ""),
      cell: (r) => {
        if (r.kind !== "RD") return "–";
        const behind = r.status === "Active" ? rdDueCount(r, today) - r.paid.length : 0;
        return <span>{r.paid.length}/{r.months}{behind > 0 && <Badge tone="warning" className="ml-1.5">{behind} due</Badge>}</span>;
      },
    },
    { id: "owed", header: "Owed today", align: "right", accessor: (r) => liability(r, today), cell: (r) => inr(liability(r, today)) },
    {
      id: "st", header: "Status", accessor: (r) => r.status,
      cell: (r) => (r.status === "Active" ? <Badge tone={r.maturityDate <= today ? "warning" : "success"}>{r.maturityDate <= today ? "Matured" : "Active"}</Badge> : <Badge>{r.closeKind}</Badge>),
    },
    {
      id: "act", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) =>
        r.status === "Active" ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.no}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {r.kind === "RD" && r.paid.length < r.months && (
                <DropdownMenuItem onSelect={() => run(() => useDB.getState().update((d) => collectRdInstalment(d, r.id, accountId(r))), "Instalment collected")}><HandCoins /> Collect instalment</DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setClosing(r)}><XCircle /> Close / pay out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Deposits"
        description="Fixed and recurring deposits from members. Money goes through the cash book; interest compounds quarterly."
        actions={<div className="flex gap-2"><Button variant="outline" onClick={() => setOpenFor("RD")}><Plus /> New RD</Button><Button onClick={() => setOpenFor("FD")}><Plus /> New FD</Button></div>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Active deposits" value={live.length} />
        <StatCard label="Fixed deposits" value={inr(live.filter((r) => r.kind === "FD").reduce((a, r) => a + r.amount, 0))} />
        <StatCard label="RD collected" value={inr(live.filter((r) => r.kind === "RD").reduce((a, r) => a + r.amount * r.paid.length, 0))} />
        <StatCard label="Owed to members" value={inr(owed)} />
      </div>
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={rows} name="deposits" getRowId={(r) => r.id} empty={<span className="flex items-center gap-2"><PiggyBank className="size-4" /> No deposits yet</span>} />
        </CardContent>
      </Card>
      {openFor && <OpenDialog kind={openFor} onClose={() => setOpenFor(null)} />}
      {closing && <CloseDialog dep={closing} onClose={() => setClosing(null)} />}
    </>
  );
}

function OpenDialog({ kind, onClose }: { kind: "FD" | "RD"; onClose: () => void }) {
  const db = useData();
  const accounts = db.accounts.filter((a) => a.active);
  const members = db.members.filter((m) => m.active);
  const [f, setF] = React.useState({ memberId: "", amount: "", rate: kind === "FD" ? "7.5" : "7", months: kind === "FD" ? "12" : "12", startDate: db.businessDate, accountId: accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? "", note: "" });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const mv = kind === "FD" ? fdMaturity(num(f.amount), num(f.rate), num(f.months)) : rdMaturity(num(f.amount), num(f.rate), num(f.months));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (openDeposit(d, { kind, memberId: f.memberId, amount: num(f.amount), rate: num(f.rate), months: num(f.months), startDate: f.startDate, accountId: f.accountId, note: f.note }), true)), setErrors, kind === "FD" ? "Fixed deposit opened" : "Recurring deposit opened");
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{kind === "FD" ? "New fixed deposit" : "New recurring deposit"}</DialogTitle>
            <DialogDescription>{kind === "FD" ? "A lump sum held for a fixed term." : "A monthly instalment. The first one is collected now."}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Member" required error={errors.memberId} className="sm:col-span-2">
              <Select value={f.memberId} onValueChange={(v) => setF((p) => ({ ...p, memberId: v }))} placeholder="Select member" options={members.map((m) => ({ value: m.id, label: `${m.name} · ${m.code}` }))} />
            </Field>
            <Field label={kind === "FD" ? "Deposit amount (₹)" : "Monthly instalment (₹)"} required error={errors.amount}><Input inputMode="decimal" value={f.amount} onChange={set("amount")} /></Field>
            <Field label="Interest rate (% p.a.)" required error={errors.rate}><Input inputMode="decimal" value={f.rate} onChange={set("rate")} /></Field>
            <Field label="Term (months)" required error={errors.months}><Input inputMode="numeric" value={f.months} onChange={set("months")} /></Field>
            <Field label="Start date" required error={errors.startDate}><Input type="date" value={f.startDate} max={db.businessDate} onChange={set("startDate")} /></Field>
            <Field label="Money goes into" required error={errors.accountId} className="sm:col-span-2">
              <Select value={f.accountId} onValueChange={(v) => setF((p) => ({ ...p, accountId: v }))} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
            </Field>
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm sm:col-span-2">
              Maturity value: <b>{num(f.amount) > 0 ? inr(mv) : "–"}</b>
              {num(f.amount) > 0 && <span className="text-muted-foreground"> on {dshow(addMonthsSafe(f.startDate, num(f.months)))}</span>}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Open deposit</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function addMonthsSafe(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !n) return date;
  const t = new Date(Date.UTC(y, m - 1 + Math.round(n), 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

function CloseDialog({ dep, onClose }: { dep: Deposit; onClose: () => void }) {
  const db = useData();
  const accounts = db.accounts.filter((a) => a.active);
  const [accountId, setAccountId] = React.useState(accounts.find((a) => a.id === dep.accountId)?.id ?? accounts[0]?.id ?? "");
  const p = payoutOn(dep, db.businessDate);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = run(() => useDB.getState().update((d) => closeDeposit(d, dep.id, accountId)), "Deposit closed and paid out");
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Close {dep.no}</DialogTitle>
            <DialogDescription>{p.premature ? "Closing before maturity: interest is paid at 1% below the deposit rate for the time held." : "The deposit has matured: the full maturity value is paid."}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
              <p>Principal: <b>{inr(p.principal)}</b></p>
              <p>Interest: <b>{inr(p.interest)}</b></p>
              <p className="mt-1 text-base">Pay out: <b>{inr(p.total)}</b>{p.premature && <Badge tone="warning" className="ml-2">Premature</Badge>}</p>
            </div>
            <Field label="Pay from"><Select value={accountId} onValueChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name }))} /></Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Pay out and close</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
