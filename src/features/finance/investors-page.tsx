"use client";

import * as React from "react";
import { HandCoins, MoreHorizontal, Pencil, Plus, Undo2, UserPlus } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { addInvestment, interestAccrued, interestDue, interestPaidTotal, investmentsOf, investorsOf, payInterest, repayInvestment, saveInvestor } from "@/lib/domain/investors";
import { submitForm } from "@/lib/domain/form-errors";
import { dshort, inr, num } from "@/lib/utils";
import type { Investment, Investor } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { PageHeader, StatCard } from "@/components/ui/page";

export function InvestorsPage() {
  const db = useData();
  const investors = investorsOf(db);
  const inv = investmentsOf(db);
  const today = db.businessDate;
  const [editor, setEditor] = React.useState<Investor | "new" | null>(null);
  const [newInv, setNewInv] = React.useState(false);
  const [act, setAct] = React.useState<{ i: Investment; kind: "interest" | "repay" } | null>(null);
  const who = (id: string) => investors.find((x) => x.id === id)?.name ?? "–";
  const live = inv.filter((x) => x.status === "Active");

  const iCols: Column<Investor>[] = [
    { id: "c", header: "Code", accessor: (r) => r.code },
    { id: "n", header: "Investor", accessor: (r) => r.name },
    { id: "m", header: "Mobile", accessor: (r) => r.mobile },
    { id: "p", header: "PAN", accessor: (r) => r.pan },
    { id: "cap", header: "Capital held", align: "right", accessor: (r) => inv.filter((x) => x.investorId === r.id && x.status === "Active").reduce((a, x) => a + x.amount, 0), cell: (r) => inr(inv.filter((x) => x.investorId === r.id && x.status === "Active").reduce((a, x) => a + x.amount, 0)) },
    { id: "s", header: "Status", accessor: (r) => (r.active ? "Active" : "Inactive"), cell: (r) => <Badge tone={r.active ? "success" : "neutral"}>{r.active ? "Active" : "Inactive"}</Badge> },
    { id: "a", header: "", noExport: true, sortable: false, align: "right", cell: (r) => <Button variant="ghost" size="icon-sm" aria-label={`Edit ${r.name}`} onClick={() => setEditor(r)}><Pencil /></Button> },
  ];
  const vCols: Column<Investment>[] = [
    { id: "no", header: "Investment", accessor: (r) => r.no },
    { id: "n", header: "Investor", accessor: (r) => who(r.investorId) },
    { id: "a", header: "Capital", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "r", header: "Rate", align: "right", accessor: (r) => r.rate, cell: (r) => `${r.rate}%` },
    { id: "s", header: "Start", accessor: (r) => r.startDate, cell: (r) => dshort(r.startDate), exportValue: (r) => dshort(r.startDate) },
    { id: "m", header: "Matures", accessor: (r) => r.maturityDate, cell: (r) => dshort(r.maturityDate), exportValue: (r) => dshort(r.maturityDate) },
    { id: "po", header: "Interest", accessor: (r) => r.payout },
    { id: "acc", header: "Accrued", align: "right", accessor: (r) => interestAccrued(r, today), cell: (r) => inr(interestAccrued(r, today)) },
    { id: "pd", header: "Paid", align: "right", accessor: (r) => interestPaidTotal(r), cell: (r) => inr(interestPaidTotal(r)) },
    { id: "du", header: "Due now", align: "right", accessor: (r) => (r.status === "Active" ? interestDue(r, today) : 0), cell: (r) => (r.status === "Active" ? inr(interestDue(r, today)) : "–") },
    { id: "st", header: "Status", accessor: (r) => r.status, cell: (r) => <Badge tone={r.status === "Active" ? (r.maturityDate <= today ? "warning" : "success") : "neutral"}>{r.status === "Active" && r.maturityDate <= today ? "Matured" : r.status}</Badge> },
    {
      id: "act", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) =>
        r.status === "Active" ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.no}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setAct({ i: r, kind: "interest" })}><HandCoins /> Pay interest</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setAct({ i: r, kind: "repay" })}><Undo2 /> Repay capital</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Investors"
        description="Money the company borrows from investors: capital in, interest out, capital back at maturity. All of it goes through the cash book."
        actions={<div className="flex gap-2"><Button variant="outline" onClick={() => setEditor("new")}><UserPlus /> New investor</Button><Button onClick={() => setNewInv(true)} disabled={!investors.some((x) => x.active)}><Plus /> New investment</Button></div>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Investors" value={investors.length} />
        <StatCard label="Capital borrowed" value={inr(live.reduce((a, x) => a + x.amount, 0))} />
        <StatCard label="Interest due now" value={inr(live.reduce((a, x) => a + interestDue(x, today), 0))} />
        <StatCard label="Interest paid to date" value={inr(inv.reduce((a, x) => a + interestPaidTotal(x), 0))} />
      </div>
      <Card className="mb-4"><CardHeader title="Investments" /><CardContent><DataTable columns={vCols} rows={inv} name="investments" getRowId={(r) => r.id} /></CardContent></Card>
      <Card><CardHeader title="Investor register" /><CardContent><DataTable columns={iCols} rows={investors} name="investors" getRowId={(r) => r.id} /></CardContent></Card>
      {editor && <InvestorDialog investor={editor === "new" ? null : editor} onClose={() => setEditor(null)} />}
      {newInv && <InvestmentDialog onClose={() => setNewInv(false)} />}
      {act && <ActionDialog i={act.i} kind={act.kind} name={who(act.i.investorId)} onClose={() => setAct(null)} />}
    </>
  );
}

function InvestorDialog({ investor, onClose }: { investor: Investor | null; onClose: () => void }) {
  const [f, setF] = React.useState({ name: investor?.name ?? "", mobile: investor?.mobile ?? "", pan: investor?.pan ?? "", email: investor?.email ?? "", active: investor?.active ?? true });
  const [, setE] = React.useState({});
  const set = (k: "name" | "mobile" | "pan" | "email") => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (saveInvestor(d, { id: investor?.id, ...f }), true)), setE, investor ? "Investor updated" : "Investor added")) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>{investor ? `Edit ${investor.name}` : "New investor"}</DialogTitle><DialogDescription>PAN is needed for interest certificates, so add it when you have it.</DialogDescription></DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={set("name")} autoFocus /></Field>
            <Field label="Mobile" required><Input inputMode="tel" value={f.mobile} onChange={set("mobile")} /></Field>
            <Field label="PAN"><Input value={f.pan} onChange={set("pan")} autoCapitalize="characters" placeholder="ABCDE1234F" /></Field>
            <Field label="Email" className="sm:col-span-2"><Input type="email" value={f.email} onChange={set("email")} /></Field>
            <CheckboxField label="Active" checked={f.active} onCheckedChange={(v) => setF((p) => ({ ...p, active: v === true }))} />
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InvestmentDialog({ onClose }: { onClose: () => void }) {
  const db = useData();
  const investors = investorsOf(db).filter((x) => x.active);
  const accounts = db.accounts.filter((a) => a.active);
  const [f, setF] = React.useState({ investorId: investors[0]?.id ?? "", amount: "", rate: "12", months: "12", startDate: db.businessDate, payout: "Monthly", accountId: accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? "" });
  const [, setE] = React.useState({});
  const set = (k: "amount" | "rate" | "months" | "startDate") => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const total = (num(f.amount) * num(f.rate) * num(f.months)) / 1200;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (addInvestment(d, { investorId: f.investorId, amount: num(f.amount), rate: num(f.rate), months: num(f.months), startDate: f.startDate, payout: f.payout as "Monthly" | "At maturity", accountId: f.accountId }), true)), setE, "Investment recorded")) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>New investment</DialogTitle><DialogDescription>Interest is simple interest per year on the capital.</DialogDescription></DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Investor" required className="sm:col-span-2"><Select value={f.investorId} onValueChange={(v) => setF((p) => ({ ...p, investorId: v }))} options={investors.map((x) => ({ value: x.id, label: `${x.name} · ${x.code}` }))} /></Field>
            <Field label="Capital (₹)" required><Input inputMode="decimal" value={f.amount} onChange={set("amount")} /></Field>
            <Field label="Interest rate (% p.a.)" required><Input inputMode="decimal" value={f.rate} onChange={set("rate")} /></Field>
            <Field label="Term (months)" required><Input inputMode="numeric" value={f.months} onChange={set("months")} /></Field>
            <Field label="Start date" required><Input type="date" value={f.startDate} max={db.businessDate} onChange={set("startDate")} /></Field>
            <Field label="Interest paid"><Select value={f.payout} onValueChange={(v) => setF((p) => ({ ...p, payout: v }))} options={[{ value: "Monthly", label: "Monthly" }, { value: "At maturity", label: "At maturity" }]} /></Field>
            <Field label="Money goes into" required><Select value={f.accountId} onValueChange={(v) => setF((p) => ({ ...p, accountId: v }))} options={accounts.map((a) => ({ value: a.id, label: a.name }))} /></Field>
            {total > 0 && <p className="text-sm text-muted-foreground sm:col-span-2">Total interest over the term: {inr(total)}</p>}
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Record investment</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ActionDialog({ i, kind, name, onClose }: { i: Investment; kind: "interest" | "repay"; name: string; onClose: () => void }) {
  const db = useData();
  const accounts = db.accounts.filter((a) => a.active);
  const [accountId, setAccountId] = React.useState(accounts.find((a) => a.id === i.accountId)?.id ?? accounts[0]?.id ?? "");
  const due = interestDue(i, db.businessDate);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = run(() => useDB.getState().update((d) => (kind === "interest" ? payInterest(d, i.id, accountId) : (repayInvestment(d, i.id, accountId), true))), kind === "interest" ? "Interest paid" : "Investment repaid");
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{kind === "interest" ? "Pay interest" : "Repay capital"}: {name}</DialogTitle>
            <DialogDescription>{kind === "interest" ? `Interest due now: ${inr(due)}` : `Capital ${inr(i.amount)} plus interest due ${inr(due)} = ${inr(i.amount + due)}`}</DialogDescription>
          </DialogHeader>
          <DialogBody><Field label="Pay from" required><Select value={accountId} onValueChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name }))} /></Field></DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">{kind === "interest" ? "Pay interest" : "Repay"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
