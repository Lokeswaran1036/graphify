"use client";

import Link from "next/link";
import { Plus, UsersRound } from "lucide-react";
import { useData } from "@/lib/store";
import { groupName, staffName } from "@/lib/engine";
import { dshort, inr } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { BatchStatusBadge } from "../components/batch-status-badge";
import { batchStatus, batchStatusLabel, batchTotal, batchesOf, type GroupBatch } from "../lib/batch";

export function BatchesPage() {
  const db = useData();
  const rows = batchesOf(db).slice().reverse();

  const columns: Column<GroupBatch>[] = [
    { id: "no", header: "Batch", accessor: (b) => b.no, cell: (b) => <Link href={`/loans/group-batches/${b.id}`} className="font-medium text-primary hover:underline">{b.no}</Link> },
    { id: "group", header: "Group", accessor: (b) => groupName(db, b.groupId) },
    { id: "created", header: "Created", accessor: (b) => b.createdOn, cell: (b) => dshort(b.createdOn) },
    { id: "members", header: "Members", align: "right", accessor: (b) => b.reqIds.length },
    { id: "total", header: "Total", align: "right", accessor: (b) => batchTotal(db, b), cell: (b) => inr(batchTotal(db, b)) },
    { id: "agent", header: "Field agent", accessor: (b) => staffName(db, b.agentId) },
    { id: "by", header: "Created by", accessor: (b) => b.createdBy },
    { id: "status", header: "Status", accessor: (b) => batchStatusLabel(batchStatus(db, b)), cell: (b) => <BatchStatusBadge status={batchStatus(db, b)} /> },
    { id: "act", header: "", noExport: true, sortable: false, align: "right", cell: (b) => <Button asChild size="sm" variant="outline"><Link href={`/loans/group-batches/${b.id}`}>Open</Link></Button> },
  ];

  return (
    <>
      <PageHeader title="Group loan batches" description="Batches of uniform loan requests created for a group." actions={<Button asChild><Link href="/loans/group-batch"><Plus /> New group batch</Link></Button>} />
      <Card>
        <DataTable
          name="group-loan-batches" columns={columns} rows={rows} getRowId={(b) => b.id} searchPlaceholder="Search batches…"
          empty={<EmptyState icon={UsersRound} title="No group batches yet" description="Create a batch to raise one loan request per member of a group." action={<Button asChild><Link href="/loans/group-batch"><Plus /> New group batch</Link></Button>} />}
        />
      </Card>
    </>
  );
}
