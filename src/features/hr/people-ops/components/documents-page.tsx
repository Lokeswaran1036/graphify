"use client";

import Link from "next/link";
import { FileText, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { run } from "@/lib/actions";
import { printDocument } from "@/lib/print";
import { useData, useDB } from "@/lib/store";
import { dshort } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { useConfirm } from "@/components/ui/confirm";
import { countPlaceholders, printableHtml } from "../lib/html";
import type { StaffDoc } from "../lib/types";

export function DocumentsPage() {
  const db = useData();
  const confirm = useConfirm();
  const staffId = (db.nav?.docS as string | undefined) ?? "";
  const docs = (db.docs as StaffDoc[] | undefined) ?? [];
  const rows = docs.filter((d) => d.staffId === staffId);

  const pick = (v: string) =>
    useDB.getState().update((d) => {
      (d.nav ??= {}).docS = v;
    });

  const remove = async (doc: StaffDoc) => {
    if (!(await confirm({ title: "Delete this document?", description: doc.title, confirmLabel: "Delete", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => { d.docs = (d.docs as StaffDoc[]).filter((x) => x.id !== doc.id); }), "Document deleted");
  };

  const columns: Column<StaffDoc>[] = [
    { id: "type", header: "Doc type", accessor: (d) => d.type, cell: (d) => <Badge tone="primary">{d.type}</Badge>, sortable: true },
    { id: "title", header: "Title", accessor: (d) => d.title, cell: (d) => <span className="font-medium">{d.title}</span>, sortable: true },
    { id: "date", header: "Issued", accessor: (d) => d.date, cell: (d) => dshort(d.date), exportValue: (d) => dshort(d.date), sortable: true },
    {
      id: "open",
      header: "Unfilled",
      accessor: (d) => countPlaceholders(d.html),
      exportValue: (d) => (countPlaceholders(d.html) ? `${countPlaceholders(d.html)} placeholders` : "Complete"),
      cell: (d) => {
        const n = countPlaceholders(d.html);
        return n ? <Badge tone="warning">{n} placeholders</Badge> : <Badge tone="success">Complete</Badge>;
      },
    },
    {
      id: "actions",
      header: "",
      noExport: true,
      align: "right",
      cell: (d) => (
        <div className="flex justify-end gap-1.5">
          <Button asChild size="sm" variant="outline"><Link href={`/documents/${d.id}`}><Pencil /> Open</Link></Button>
          <Button size="sm" variant="outline" onClick={() => printDocument(db, d.title, printableHtml(d.html))}><Printer /> Print</Button>
          <Button size="icon-sm" variant="ghost" aria-label={`Delete ${d.title}`} onClick={() => remove(d)}><Trash2 /></Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Staff documents"
        description="Offer, appointment, confirmation, experience and relieving letters, per staff member."
        actions={<Button asChild><Link href="/documents/new"><Plus /> New document</Link></Button>}
      />
      <div className="mb-4 max-w-sm">
        <Select value={staffId} onValueChange={pick} placeholder="Select staff member" aria-label="Staff member" options={db.staff.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} />
      </div>
      <Card>
        {staffId ? (
          <DataTable
            columns={columns}
            rows={rows}
            name="staff-documents"
            getRowId={(d) => d.id}
            empty={<EmptyState icon={FileText} title="No documents for this staff member" action={<Button asChild><Link href="/documents/new"><Plus /> New document</Link></Button>} />}
          />
        ) : (
          <EmptyState icon={FileText} title="Select a staff member" description="Choose a staff member above to view their documents." />
        )}
      </Card>
    </>
  );
}
