"use client";

import * as React from "react";
import { BadgeIndianRupee, Check, Plus, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { acctBal, staffName } from "@/lib/engine";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { dshort, inr, inr2, monthLabel } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, KV } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { approveSalary, bulkGenerate, deleteDraft, hasProfile, hrMonth, mkSalary, paySalary, saveSalary, salaryOf, type SalaryInput } from "../lib/payroll";
import type { SalaryRecord } from "../lib/types";

export function SalaryPage() {
  const db = useData();
  const confirm = useConfirm();
  const [ms, setMs] = React.useState(hrMonth(db));
  const [editing, setEditing] = React.useState<SalaryRecord | "new" | null>(null);
  const [paying, setPaying] = React.useState<SalaryRecord | null>(null);

  const month = ms || hrMonth(db);
  const rows = salaryOf(db).filter((r) => r.month === month);
  const net = rows.reduce((a, r) => a + r.net, 0);

  const generate = () => {
    const res = run(() => useDB.getState().update((d) => bulkGenerate(d, month)));
    if (!res) return;
    if (res.missing.length) toast.warning(`Generated ${res.n} salary record(s). No salary profile for: ${res.missing.join(", ")}`);
    else toast.success(`Generated ${res.n} salary record(s)`);
  };
  const remove = async (r: SalaryRecord) => {
    if (!(await confirm({ title: "Delete this draft salary record?", description: `${staffName(db, r.staffId)} · ${monthLabel(r.month)}`, confirmLabel: "Delete", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => deleteDraft(d, r.id)), "Draft deleted");
  };

  const columns: Column<SalaryRecord>[] = [
    { id: "staff", header: "Staff", accessor: (r) => staffName(db, r.staffId), cell: (r) => <span className="font-medium">{staffName(db, r.staffId)}</span> },
    {
      id: "days", header: "Days", align: "center", accessor: (r) => r.days,
      cell: (r) => (r.noAtt ? <span title="No attendance marked – full month assumed">{r.days}<span className="text-muted-foreground">*</span></span> : r.days),
    },
    { id: "base", header: "Base", align: "right", accessor: (r) => r.base, cell: (r) => inr(r.base) },
    { id: "allow", header: "Allowances", align: "right", accessor: (r) => r.allow, cell: (r) => inr(r.allow) },
    { id: "gross", header: "Gross", align: "right", accessor: (r) => r.gross, cell: (r) => inr(r.gross) },
    { id: "tds", header: "TDS", align: "right", accessor: (r) => r.tds, cell: (r) => <span className="text-danger">{inr(r.tds)}</span> },
    { id: "pf", header: "PF", align: "right", accessor: (r) => r.pf, cell: (r) => <span className="text-danger">{inr(r.pf)}</span> },
    { id: "net", header: "Net", align: "right", accessor: (r) => r.net, cell: (r) => <b className="text-success">{inr(r.net)}</b> },
    { id: "status", header: "Status", accessor: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
    {
      id: "actions", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) =>
        r.status === "Draft" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="sm" onClick={() => run(() => useDB.getState().update((d) => approveSalary(d, r.id)), "Salary approved")}><Check /> Approve</Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(r)}>Edit</Button>
            <Button size="icon-sm" variant="ghost" onClick={() => remove(r)} aria-label={`Delete draft for ${staffName(db, r.staffId)}`}><Trash2 className="text-danger" /></Button>
          </div>
        ) : r.status === "Approved" ? (
          <Button size="sm" variant="success" onClick={() => setPaying(r)}><BadgeIndianRupee /> Pay</Button>
        ) : (
          <span className="text-xs text-muted-foreground">{dshort(r.paidOn)} · {r.voucher}</span>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Salary"
        description="Monthly payroll: generate from salary profiles and attendance, approve, then pay."
        actions={
          <>
            <Input type="month" value={ms} onChange={(e) => setMs(e.target.value)} className="w-40" aria-label="Payroll month" />
            <Button variant="outline" onClick={generate}><Zap /> Bulk generate</Button>
            <Button onClick={() => setEditing("new")}><Plus /> Add record</Button>
          </>
        }
      />
      <Grid cols={3} className="mb-4">
        <StatCard label={`Total net · ${monthLabel(month)}`} value={inr(net)} sub={`${rows.length} record(s)`} icon={BadgeIndianRupee} />
        <StatCard label="Drafts" value={rows.filter((r) => r.status === "Draft").length} sub="Waiting for approval" />
        <StatCard label="Paid" value={`${rows.filter((r) => r.status === "Paid").length} / ${rows.length}`} sub={inr(rows.filter((r) => r.status === "Paid").reduce((a, r) => a + r.net, 0))} tone="success" />
      </Grid>
      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={columns}
            rows={rows}
            name={`salary-${month}`}
            getRowId={(r) => r.id}
            empty={<EmptyState icon={BadgeIndianRupee} title={`No salary records for ${monthLabel(month)}`} description="Bulk generate computes them from salary profiles and attendance." action={<Button onClick={generate}><Zap /> Bulk generate</Button>} />}
          />
          {rows.some((r) => r.noAtt) && <p className="mt-3 text-xs text-muted-foreground">* No attendance was marked for the month, so the full month is assumed.</p>}
        </CardContent>
      </Card>
      {editing && <RecordDialog record={editing === "new" ? undefined : editing} month={month} onClose={() => setEditing(null)} />}
      {paying && <PayDialog record={paying} onClose={() => setPaying(null)} />}
    </>
  );
}

function RecordDialog({ record, month, onClose }: { record?: SalaryRecord; month: string; onClose: () => void }) {
  const db = useData();
  const [f, setF] = React.useState<SalaryInput>({
    staffId: record?.staffId ?? "", days: String(record?.days ?? 26), base: String(record?.base ?? 0), allow: String(record?.allow ?? 0), pf: String(record?.pf ?? 0), tds: String(record?.tds ?? 0),
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = (k: keyof SalaryInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const pickStaff = (staffId: string) => {
    const s = db.staff.find((x) => x.id === staffId);
    if (s && hasProfile(s)) {
      const x = mkSalary(db, s, month);
      return setF({ staffId, days: String(x.days), base: String(x.base), allow: String(x.allow), pf: String(x.pf), tds: String(x.tds) });
    }
    setF({ ...f, staffId });
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (saveSalary(d, f, month, record?.id), true)), setErrors, "Salary record saved")) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>{record ? "Edit" : "Add"} salary record · {monthLabel(month)}</DialogTitle>
            <DialogDescription>Tip: use Bulk generate to compute these from the salary profile and attendance.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Staff" required error={errors.staffId}>
              <Select value={f.staffId} onValueChange={pickStaff} disabled={!!record} placeholder="Select staff" aria-invalid={!!errors.staffId} options={db.staff.filter((s) => s.active || s.id === record?.staffId).map((s) => ({ value: s.id, label: s.name }))} />
            </Field>
            <Field label="Days paid" error={errors.days}><Input type="number" step="0.5" value={f.days} onChange={set("days")} aria-invalid={!!errors.days} /></Field>
            <Field label="Base (₹)"><Input type="number" value={f.base} onChange={set("base")} /></Field>
            <Field label="Allowances (₹)"><Input type="number" value={f.allow} onChange={set("allow")} /></Field>
            <Field label="PF (₹)"><Input type="number" value={f.pf} onChange={set("pf")} /></Field>
            <Field label="TDS (₹)"><Input type="number" value={f.tds} onChange={set("tds")} /></Field>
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

function PayDialog({ record, onClose }: { record: SalaryRecord; onClose: () => void }) {
  const db = useData();
  const [accountId, setAccountId] = React.useState(db.accounts.find((a) => a.kind === "Cash")?.id ?? "");
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const pay = (e: React.FormEvent) => {
    e.preventDefault();
    const no = submitForm(() => useDB.getState().update((d) => paySalary(d, record.id, accountId)), setErrors);
    if (no) {
      toast.success(`Salary paid · voucher ${no}`);
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={pay} noValidate className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Pay salary · {staffName(db, record.staffId)}</DialogTitle>
            <DialogDescription>{monthLabel(record.month)}. Posts a payment voucher under Salaries (5001).</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <KV label="Net payable"><b>{inr2(record.net)}</b></KV>
            <Field label="Pay from account" required error={errors.accountId}>
              <Select value={accountId} onValueChange={setAccountId} placeholder="Select" aria-invalid={!!errors.accountId} options={db.accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: `${a.name} (${inr2(acctBal(db, a.id))})` }))} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="success">Pay</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
