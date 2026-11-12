"use client";

import { Can } from "@/components/ui/can";
import * as React from "react";
import Link from "next/link";
import { ArrowLeftRight, Banknote, Landmark, MoreHorizontal, Plus, Wallet, Coins } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { acctBal, branchName } from "@/lib/engine";
import { cashTotals } from "@/lib/selectors";
import { run } from "@/lib/actions";
import { FieldError, submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { inr2, inrShort } from "@/lib/utils";
import type { Account } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { adjustBalance, adjustmentDiff, saveAccount, toggleAccount } from "./lib";

export function AccountsPage() {
  const db = useData();
  const [editing, setEditing] = React.useState<Account | "new" | null>(null);
  const [adjusting, setAdjusting] = React.useState<Account | null>(null);

  const ct = cashTotals(db);
  const sumKind = (k: string) => db.accounts.filter((a) => a.kind === k).reduce((s, a) => s + acctBal(db, a.id), 0);
  const count = (k: string) => db.accounts.filter((a) => a.kind === k).length;

  const toggle = (a: Account) => {
    run(() => useDB.getState().update((d) => toggleAccount(d, a.id)), a.active ? "Account disabled" : "Account enabled");
  };

  const columns: Column<Account>[] = [
    {
      id: "name", header: "Nickname / Bank", accessor: (r) => r.name,
      cell: (r) => (
        <span className="font-medium">
          {r.name} {r.isDefault && <Badge tone="primary" className="ml-1">DEFAULT</Badge>}
        </span>
      ),
    },
    { id: "kind", header: "Kind", accessor: (r) => r.kind, cell: (r) => <Badge tone={r.kind === "Bank" ? "info" : "warning"}>{r.kind}</Badge> },
    { id: "branch", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
    { id: "accNo", header: "Account no", accessor: (r) => r.accNo },
    { id: "opening", header: "Opening balance", align: "right", accessor: (r) => r.opening, cell: (r) => inr2(r.opening) },
    { id: "bal", header: "Current balance", align: "right", accessor: (r) => acctBal(db, r.id), cell: (r) => <span className="font-semibold">{inr2(acctBal(db, r.id))}</span> },
    { id: "status", header: "Status", accessor: (r) => (r.active ? "Active" : "Disabled"), cell: (r) => <StatusBadge status={r.active ? "Active" : "Disabled"} /> },
    {
      id: "actions", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button asChild variant="outline" size="sm"><Link href={`/ledger?a=${r.id}`}>Statement</Link></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${r.name}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setAdjusting(r)}>Balance adjust</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setEditing(r)}>Edit</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => toggle(r)}>{r.active ? "Disable" : "Enable"}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Cash & Bank Accounts"
        description="Every money bucket the company owns: cash drawers, bank accounts and petty cash floats."
        actions={
          <>
            <Can perm="finance.post"><Button asChild variant="outline"><Link href="/transfer"><ArrowLeftRight /> Transfer</Link></Button></Can>
            <Can perm="finance.post"><Button onClick={() => setEditing("new")}><Plus /> New account</Button></Can>
          </>
        }
      />
      <Grid cols={4} className="mb-4">
        <StatCard label="Total cash-in-hand" icon={Banknote} tone="success" value={inrShort(sumKind("Cash"))} sub={`${count("Cash")} cash drawers`} />
        <StatCard label="Total bank balance" icon={Landmark} tone="primary" value={inrShort(ct.bank)} sub={`${count("Bank")} bank accounts`} />
        <StatCard label="Total petty cash" icon={Coins} tone="warning" value={inrShort(sumKind("Petty"))} sub={`${count("Petty")} petty floats`} />
        <StatCard label="Grand total" icon={Wallet} value={inrShort(ct.total)} sub={`${db.accounts.length} active buckets`} />
      </Grid>
      <Card>
        <CardHeader title="All accounts" />
        <CardContent>
          <DataTable columns={columns} rows={db.accounts} name="accounts" getRowId={(r) => r.id} rowClassName={(r) => (r.active ? undefined : "opacity-60")} />
        </CardContent>
      </Card>
      {editing && <AccountDialog account={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {adjusting && <AdjustDialog account={adjusting} onClose={() => setAdjusting(null)} />}
    </>
  );
}

function AccountDialog({ account, onClose }: { account?: Account; onClose: () => void }) {
  const db = useData();
  const [f, setF] = React.useState({
    name: account?.name ?? "", kind: account?.kind ?? "Cash", branchId: account?.branchId ?? db.branches.find((b) => b.active)?.id ?? "",
    accNo: account?.accNo ?? "", opening: "0",
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (saveAccount(d, f, account?.id), true)), setErrors, "Account saved");
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{account ? "Edit account" : "New account"}</DialogTitle>
            <DialogDescription>{account ? "The opening balance cannot be changed. Use Balance adjust to correct the book balance." : "A cash drawer, bank account or petty cash float."}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={errors.name} className="sm:col-span-2">
              <Input value={f.name} onChange={set("name")} aria-invalid={!!errors.name} autoFocus />
            </Field>
            <Field label="Kind">
              <Select value={f.kind} onChange={set("kind")} options={["Cash", "Bank", "Petty"].map((v) => ({ value: v, label: v }))} />
            </Field>
            <Field label="Branch" error={errors.branchId}>
              <Select value={f.branchId} onChange={set("branchId")} aria-invalid={!!errors.branchId} options={db.branches.filter((b) => b.active || b.id === account?.branchId).map((b) => ({ value: b.id, label: b.name }))} />
            </Field>
            <Field label="Account no" error={errors.accNo}>
              <Input value={f.accNo} onChange={set("accNo")} aria-invalid={!!errors.accNo} />
            </Field>
            {!account && (
              <Field label="Opening balance" error={errors.opening}>
                <Input type="number" step="0.01" value={f.opening} onChange={set("opening")} aria-invalid={!!errors.opening} />
              </Field>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AdjustDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  const db = useData();
  const current = acctBal(db, account.id);
  const [actual, setActual] = React.useState(String(current));
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (adjustmentDiff(db, account.id, actual) === 0) {
        toast.warning("No difference");
        setErrors({ actual: "No difference between the book balance and the actual balance" });
        return;
      }
    } catch (err) {
      if (err instanceof FieldError) setErrors({ [err.field]: err.message });
      toast.error(err instanceof Error ? err.message : "Invalid balance");
      return;
    }
    const diff = submitForm(() => useDB.getState().update((d) => adjustBalance(d, account.id, actual, reason)), setErrors);
    if (diff !== undefined) {
      toast.success("Adjusted by " + inr2(diff));
      onClose();
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Balance adjust — {account.name}</DialogTitle>
            <DialogDescription>Book balance now {inr2(current)}. Enter the actual (counted / bank-statement) balance; the difference is posted as an adjustment.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field label="Actual balance" error={errors.actual}>
              <Input type="number" step="0.01" value={actual} onChange={(e) => setActual(e.target.value)} aria-invalid={!!errors.actual} autoFocus />
            </Field>
            <Field label="Reason" required error={errors.reason}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!errors.reason} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Post adjustment</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
