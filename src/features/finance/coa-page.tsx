"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { addHead } from "./lib";

type Head = [string, string, string];
const TYPE_TONE: Record<string, Tone> = { Income: "success", Expense: "danger" };
const TYPES = ["Income", "Expense", "Capital", "Asset", "Liability"];

export function ChartOfAccountsPage() {
  const db = useData();
  const [open, setOpen] = React.useState(false);
  const columns: Column<Head>[] = [
    { id: "code", header: "Code", accessor: (r) => r[0], cell: (r) => <span className="font-medium">{r[0]}</span> },
    { id: "name", header: "Name", accessor: (r) => r[1] },
    { id: "type", header: "Type", accessor: (r) => r[2], cell: (r) => <Badge tone={TYPE_TONE[r[2]] ?? "info"}>{r[2]}</Badge> },
  ];
  return (
    <>
      <PageHeader title="Chart of Accounts" description="Account heads used on receipt and payment vouchers." actions={<Button onClick={() => setOpen(true)}><Plus /> Add head</Button>} />
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={db.heads} name="chart-of-accounts" getRowId={(r) => r[0]} />
        </CardContent>
      </Card>
      {open && <HeadDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function HeadDialog({ onClose }: { onClose: () => void }) {
  const [f, setF] = React.useState({ code: "", name: "", type: "Income" });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (addHead(d, f.code, f.name, f.type), true)), setErrors, "Account head added");
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Add account head</DialogTitle>
            <DialogDescription>Heads classify the lines of receipt and payment vouchers.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Code" required error={errors.code}>
              <Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} aria-invalid={!!errors.code} autoFocus />
            </Field>
            <Field label="Type">
              <Select value={f.type} onValueChange={(type) => setF({ ...f, type })} options={TYPES.map((t) => ({ value: t, label: t }))} />
            </Field>
            <Field label="Name" required error={errors.name} className="sm:col-span-2">
              <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={!!errors.name} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Add</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
