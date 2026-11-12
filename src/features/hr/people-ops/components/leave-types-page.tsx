"use client";

import * as React from "react";
import { Pencil, Plus, Sprout, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { useConfirm } from "@/components/ui/confirm";
import { commit } from "../lib/commit";
import { deleteLeaveType, leaveTypesOf, saveLeaveType, seedBalances } from "../lib/leave";
import type { LeaveType } from "../lib/types";

export function LeaveTypesPage() {
  const db = useData();
  const confirm = useConfirm();
  const [editing, setEditing] = React.useState<LeaveType | "new" | null>(null);
  const year = db.businessDate.slice(0, 4);

  const seed = () => {
    const r = run(() => useDB.getState().update((d) => seedBalances(d)));
    if (r) toast.success(`Seeded ${r.count} balances for ${r.year}`);
  };

  const remove = async (t: LeaveType) => {
    if (!(await confirm({ title: "Delete this leave type?", description: t.name, confirmLabel: "Delete", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => deleteLeaveType(d, t.id)), "Leave type deleted");
  };

  const columns: Column<LeaveType>[] = [
    { id: "name", header: "Type", accessor: (t) => t.name, cell: (t) => <span className="font-medium">{t.name}</span>, sortable: true },
    { id: "max", header: "Max days", accessor: (t) => t.max, align: "right", className: "tabular", sortable: true },
    { id: "paid", header: "Paid", accessor: (t) => (t.paid ? "Paid" : "Unpaid"), cell: (t) => <Badge tone={t.paid ? "success" : "neutral"}>{t.paid ? "Paid" : "Unpaid"}</Badge> },
    { id: "active", header: "Active", accessor: (t) => (t.active ? "Active" : "Inactive"), cell: (t) => <Badge tone={t.active ? "success" : "neutral"} dot>{t.active ? "Active" : "Inactive"}</Badge> },
    {
      id: "act",
      header: "",
      noExport: true,
      align: "right",
      cell: (t) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => setEditing(t)}><Pencil /> Edit</Button>
          <Button size="icon-sm" variant="ghost" aria-label={`Delete ${t.name}`} onClick={() => remove(t)}><Trash2 /></Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Leave types"
        description="Leave categories, yearly allowance and whether they are paid."
        actions={
          <>
            <Button variant="outline" onClick={seed}><Sprout /> Seed balances {year}</Button>
            <Button onClick={() => setEditing("new")}><Plus /> Add leave type</Button>
          </>
        }
      />
      <Card>
        <DataTable
          columns={columns}
          rows={leaveTypesOf(db)}
          name="leave-types"
          searchable={false}
          getRowId={(t) => t.id}
          empty={<EmptyState icon={Tags} title="No leave types" action={<Button onClick={() => setEditing("new")}><Plus /> Add leave type</Button>} />}
        />
      </Card>
      {editing && <TypeDialog key={editing === "new" ? "new" : editing.id} type={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function TypeDialog({ type, onClose }: { type: LeaveType | null; onClose: () => void }) {
  const [name, setName] = React.useState(type?.name ?? "");
  const [max, setMax] = React.useState(String(type?.max ?? 12));
  const [paid, setPaid] = React.useState(type?.paid ?? true);
  const [active, setActive] = React.useState(type?.active ?? true);
  const [error, setError] = React.useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2 || n.length > 40) return setError("Leave type name must be 2 to 40 characters");
    setError("");
    if (commit((d) => saveLeaveType(d, type?.id ?? null, { name: n, max: max.trim() === "" ? NaN : Number(max), paid, active }), "Saved")) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>{type ? "Edit leave type" : "Add leave type"}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field label="Type name" required error={error}>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Casual Leave" aria-invalid={!!error} aria-label="Type name" autoFocus />
            </Field>
            <Field label="Max days / year">
              <Input type="number" min={0} value={max} onChange={(e) => setMax(e.target.value)} aria-label="Max days per year" />
            </Field>
            <CheckboxField label="Paid leave" checked={paid} onCheckedChange={(v) => setPaid(v === true)} />
            <CheckboxField label="Active" checked={active} onCheckedChange={(v) => setActive(v === true)} />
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
