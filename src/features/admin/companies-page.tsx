"use client";

import Link from "next/link";
import { Pencil } from "lucide-react";
import { useData } from "@/lib/store";
import { dshort } from "@/lib/utils";
import type { Company } from "@/lib/types";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page";

export function CompaniesPage() {
  const db = useData();
  const columns: Column<Company>[] = [
    { id: "code", header: "Code", accessor: (r) => r.code, cell: (r) => <span className="font-semibold text-primary">{r.code}</span> },
    { id: "name", header: "Company name", accessor: (r) => r.name },
    { id: "phone", header: "Phone", accessor: (r) => r.phone },
    { id: "email", header: "Email", accessor: (r) => r.email },
    { id: "gstin", header: "GSTIN", accessor: (r) => r.gstin || "—" },
    { id: "created", header: "Created", accessor: (r) => r.created, exportValue: (r) => dshort(r.created), cell: (r) => dshort(r.created) },
    { id: "status", header: "Status", accessor: (r) => (r.active ? "Active" : "Disabled"), cell: (r) => <StatusBadge status={r.active ? "Active" : "Disabled"} /> },
    {
      id: "actions", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: () => <Button asChild variant="outline" size="sm"><Link href="/company/edit"><Pencil /> Edit</Link></Button>,
    },
  ];
  return (
    <>
      <PageHeader title="Companies" description="Company (tenant) profile." />
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={[db.company]} name="companies" searchable={false} getRowId={(r) => r.code} />
        </CardContent>
      </Card>
    </>
  );
}
