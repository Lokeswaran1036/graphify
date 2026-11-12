"use client";

import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import type { Branch } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page";
import { toggleBranch } from "./lib";

export function BranchesPage() {
  const db = useData();
  const columns: Column<Branch>[] = [
    { id: "code", header: "Code", accessor: (r) => r.code, cell: (r) => <span className="font-semibold text-primary">{r.code}</span> },
    { id: "name", header: "Branch name", accessor: (r) => r.name },
    { id: "type", header: "Type", accessor: (r) => r.type, cell: (r) => <Badge>{r.type}</Badge> },
    { id: "city", header: "City", accessor: (r) => r.city },
    { id: "manager", header: "Manager", accessor: (r) => r.manager },
    { id: "phone", header: "Phone", accessor: (r) => r.phone },
    { id: "status", header: "Status", accessor: (r) => (r.active ? "Active" : "Disabled"), cell: (r) => <StatusBadge status={r.active ? "Active" : "Disabled"} /> },
    {
      id: "actions", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button asChild variant="outline" size="sm"><Link href={`/branches/${r.id}`}><Pencil /> Edit</Link></Button>
          <Button variant="outline" size="sm" onClick={() => run(() => useDB.getState().update((d) => toggleBranch(d, r.id)), r.active ? "Branch disabled" : "Branch enabled")}>
            {r.active ? "Disable" : "Enable"}
          </Button>
        </div>
      ),
    },
  ];
  return (
    <>
      <PageHeader title="Branches" description="Branch master. A new branch also gets its own cash drawer." actions={<Button asChild><Link href="/branches/new"><Plus /> New branch</Link></Button>} />
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={db.branches} name="branches" getRowId={(r) => r.id} rowClassName={(r) => (r.active ? undefined : "opacity-60")} />
        </CardContent>
      </Card>
    </>
  );
}
