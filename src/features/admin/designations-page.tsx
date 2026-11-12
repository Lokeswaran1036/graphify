"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { addDesignation, deleteDesignation } from "./lib";

export function DesignationsPage() {
  const db = useData();
  const [name, setName] = React.useState("");
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (addDesignation(d, name), true)), setErrors, "Designation added")) setName("");
  };
  const remove = (n: string) => {
    if (db.staff.some((s) => s.designation === n)) return void toast.error("In use by staff");
    run(() => useDB.getState().update((d) => deleteDesignation(d, n)), "Designation deleted");
  };

  const rows = db.designations.map((n) => ({ n }));
  const columns: Column<{ n: string }>[] = [
    { id: "n", header: "Designation", accessor: (r) => r.n },
    { id: "staff", header: "Staff", align: "right", accessor: (r) => db.staff.filter((s) => s.designation === r.n).length },
    {
      id: "actions", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) => <Button variant="ghost" size="icon-sm" onClick={() => remove(r.n)} aria-label={`Delete ${r.n}`}><Trash2 className="text-danger" /></Button>,
    },
  ];

  return (
    <>
      <PageHeader title="Designations" description="Job titles available when adding staff. A title in use cannot be deleted." />
      <Card className="mb-4">
        <CardContent className="pt-4">
          <form onSubmit={add} noValidate className="flex flex-wrap items-start gap-2">
            <Field error={errors.name} className="w-full max-w-xs">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New designation" aria-label="New designation" aria-invalid={!!errors.name} />
            </Field>
            <Button type="submit"><Plus /> Add</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={rows} name="designations" getRowId={(r) => r.n} />
        </CardContent>
      </Card>
    </>
  );
}
