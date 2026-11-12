"use client";

import * as React from "react";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { branchName } from "@/lib/engine";
import { run } from "@/lib/actions";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { inr } from "@/lib/utils";
import type { Staff } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { deleteStaff, saveStaff, staffDeleteBlock, type StaffInput } from "../lib/staff";

export function StaffPage() {
  const db = useData();
  const confirm = useConfirm();
  const [editing, setEditing] = React.useState<Staff | "new" | null>(null);

  const remove = async (s: Staff) => {
    const why = staffDeleteBlock(db, s);
    if (why) return void toast.error(why);
    if (!(await confirm({ title: `Delete ${s.name}?`, description: "This staff record will be removed permanently.", confirmLabel: "Delete", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => deleteStaff(d, s.id)), "Staff deleted");
  };

  const columns: Column<Staff>[] = [
    { id: "name", header: "Name", accessor: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span> },
    { id: "designation", header: "Designation", accessor: (r) => r.designation },
    { id: "role", header: "Role", accessor: (r) => r.role, cell: (r) => <Badge tone="primary">{r.role}</Badge> },
    { id: "branch", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
    { id: "joined", header: "Joined", accessor: (r) => r.joined ?? "" },
    { id: "ctc", header: "CTC", align: "right", accessor: (r) => r.ctc, cell: (r) => inr(r.ctc) },
    { id: "status", header: "Status", accessor: (r) => (r.active ? "Active" : "Inactive"), cell: (r) => <StatusBadge status={r.active ? "Active" : "Inactive"} /> },
    {
      id: "actions", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setEditing(r)}><Pencil /> Edit</Button>
          <Button variant="ghost" size="icon-sm" onClick={() => remove(r)} aria-label={`Delete ${r.name}`}><Trash2 className="text-danger" /></Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Staff" description="Everyone who works for the company, with role, branch and monthly CTC." actions={<Button onClick={() => setEditing("new")}><Plus /> Add staff</Button>} />
      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={columns}
            rows={db.staff}
            name="staff"
            getRowId={(r) => r.id}
            rowClassName={(r) => (r.active ? undefined : "opacity-60")}
            empty={<EmptyState icon={Users} title="No staff yet" description="Add your first staff member to start attendance and payroll." action={<Button onClick={() => setEditing("new")}><Plus /> Add staff</Button>} />}
          />
        </CardContent>
      </Card>
      {editing && <StaffDialog staff={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function StaffDialog({ staff, onClose }: { staff?: Staff; onClose: () => void }) {
  const db = useData();
  const [f, setF] = React.useState<StaffInput>({
    name: staff?.name ?? "", designation: staff?.designation ?? db.designations[0] ?? "", role: staff?.role ?? db.roles[0]?.[0] ?? "",
    branchId: staff?.branchId ?? db.branches.find((b) => b.active)?.id ?? "", ctc: String(staff?.ctc ?? 0), address: staff?.address ?? "",
    joined: staff?.joined ?? "", email: staff?.email ?? "", active: staff?.active ?? true,
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = (k: keyof StaffInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (saveStaff(d, f, staff?.id), true)), setErrors, "Staff saved");
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>{staff ? "Edit staff" : "Add staff"}</DialogTitle>
            <DialogDescription>Personal and employment details of a staff member.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={errors.name} className="sm:col-span-2">
              <Input value={f.name} onChange={set("name")} aria-invalid={!!errors.name} autoFocus />
            </Field>
            <Field label="Designation" error={errors.designation}>
              <Select value={f.designation} onChange={set("designation")} placeholder="Select" aria-invalid={!!errors.designation} options={db.designations.map((v) => ({ value: v, label: v }))} />
            </Field>
            <Field label="Role" error={errors.role}>
              <Select value={f.role} onChange={set("role")} placeholder="Select" aria-invalid={!!errors.role} options={db.roles.map(([v, hint]) => ({ value: v, label: `${v} — ${hint}` }))} />
            </Field>
            <Field label="Branch" error={errors.branchId}>
              <Select value={f.branchId} onChange={set("branchId")} aria-invalid={!!errors.branchId} options={db.branches.filter((b) => b.active || b.id === staff?.branchId).map((b) => ({ value: b.id, label: b.name }))} />
            </Field>
            <Field label="CTC (₹ / month)" error={errors.ctc}>
              <Input type="number" step="any" value={f.ctc} onChange={set("ctc")} aria-invalid={!!errors.ctc} />
            </Field>
            <Field label="Joining date" error={errors.joined}>
              <Input type="date" value={f.joined} onChange={set("joined")} aria-invalid={!!errors.joined} />
            </Field>
            <Field label="Email" error={errors.email}>
              <Input type="email" value={f.email} onChange={set("email")} aria-invalid={!!errors.email} />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <Input value={f.address} onChange={set("address")} />
            </Field>
            {staff && (
              <CheckboxField className="sm:col-span-2" label="Active" hint="Inactive staff stay on record but are hidden from attendance, payroll and new assignments." checked={f.active} onCheckedChange={(v) => setF({ ...f, active: v === true })} />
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
