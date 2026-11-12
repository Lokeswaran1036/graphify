"use client";

import { Check, ClipboardCheck, X } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { staffName } from "@/lib/engine";
import { useData, useDB } from "@/lib/store";
import { dshort } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { useConfirm } from "@/components/ui/confirm";
import { approveLeave, leavesOf, rejectLeave, typeName } from "../lib/leave";
import type { Leave } from "../lib/types";

export function LeaveApprovalsPage() {
  const db = useData();
  const confirm = useConfirm();
  const rows = leavesOf(db).filter((l) => l.status === "Pending");

  const approve = (l: Leave) => {
    if (run(() => useDB.getState().update((d) => approveLeave(d, l.id))) !== undefined) toast.success("Leave approved – attendance updated");
  };
  const reject = async (l: Leave) => {
    if (!(await confirm({ title: "Reject this leave application?", description: `${staffName(db, l.staffId)}, ${typeName(db, l.typeId)}`, confirmLabel: "Reject", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => rejectLeave(d, l.id)), "Leave rejected");
  };

  const columns: Column<Leave>[] = [
    { id: "staff", header: "Staff", accessor: (l) => staffName(db, l.staffId), cell: (l) => <span className="font-medium">{staffName(db, l.staffId)}</span>, sortable: true },
    { id: "type", header: "Type", accessor: (l) => typeName(db, l.typeId) },
    { id: "from", header: "From", accessor: (l) => l.from, cell: (l) => dshort(l.from), exportValue: (l) => dshort(l.from), sortable: true },
    { id: "to", header: "To", accessor: (l) => l.to, cell: (l) => dshort(l.to), exportValue: (l) => dshort(l.to) },
    { id: "days", header: "Days", accessor: (l) => l.days, align: "right", className: "tabular" },
    { id: "reason", header: "Reason", accessor: (l) => l.reason, className: "max-w-64 truncate" },
    { id: "applied", header: "Applied", accessor: (l) => l.applied, cell: (l) => dshort(l.applied), exportValue: (l) => dshort(l.applied) },
    {
      id: "act",
      header: "",
      noExport: true,
      align: "right",
      cell: (l) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="success" onClick={() => approve(l)}><Check /> Approve</Button>
          <Button size="sm" variant="outline" onClick={() => reject(l)}><X /> Reject</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Leave approvals" description="Approving a leave marks the working days as Leave (or Half day) in attendance." />
      <Card>
        <DataTable columns={columns} rows={rows} name="leave-approvals" getRowId={(l) => l.id} empty={<EmptyState icon={ClipboardCheck} title="No pending leave applications" description="Applications waiting for a decision appear here." />} />
      </Card>
    </>
  );
}
