"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRightLeft, Check, Plus, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { branchName, staffName } from "@/lib/engine";
import { useData, useDB } from "@/lib/store";
import { dshort } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { useConfirm } from "@/components/ui/confirm";
import { approveTransfer, rejectTransfer, revertTransfer, transfersOf } from "../lib/transfers";
import type { Transfer } from "../lib/types";

export function TransfersPage() {
  const db = useData();
  const confirm = useConfirm();
  const [status, setStatus] = React.useState("");
  const all = transfersOf(db);
  const rows = all.filter((t) => !status || t.status === status).reverse();

  const approve = (t: Transfer) => {
    const msg = run(() => useDB.getState().update((d) => approveTransfer(d, t.id)));
    if (msg) toast.success(msg);
  };
  const reject = async (t: Transfer) => {
    if (!(await confirm({ title: "Reject this transfer request?", description: `${staffName(db, t.staffId)} will stay in ${branchName(db, t.from)}.`, confirmLabel: "Reject", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => rejectTransfer(d, t.id)), "Transfer request rejected");
  };
  const revert = async (t: Transfer) => {
    if (!(await confirm({ title: "Revert this temporary transfer?", description: `${staffName(db, t.staffId)} will move back to ${branchName(db, t.from)}.`, confirmLabel: "Revert" }))) return;
    run(() => useDB.getState().update((d) => revertTransfer(d, t.id)), "Transfer reverted");
  };

  const columns: Column<Transfer>[] = [
    { id: "staff", header: "Staff", accessor: (t) => staffName(db, t.staffId), cell: (t) => <span className="font-medium">{staffName(db, t.staffId)}</span>, sortable: true },
    { id: "from", header: "From branch", accessor: (t) => branchName(db, t.from) },
    { id: "to", header: "To branch", accessor: (t) => branchName(db, t.to) },
    { id: "date", header: "Effective", accessor: (t) => t.date, cell: (t) => dshort(t.date), exportValue: (t) => dshort(t.date), sortable: true },
    { id: "type", header: "Type", accessor: (t) => t.type + (t.reverted ? " (reverted)" : "") },
    { id: "by", header: "Requested by", accessor: (t) => t.by },
    { id: "reason", header: "Reason", accessor: (t) => t.reason, className: "max-w-56 truncate" },
    { id: "status", header: "Status", accessor: (t) => t.status, cell: (t) => <StatusBadge status={t.status} /> },
    {
      id: "actions",
      header: "",
      noExport: true,
      align: "right",
      cell: (t) =>
        t.status === "Pending" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="success" onClick={() => approve(t)}><Check /> Approve</Button>
            <Button size="sm" variant="outline" onClick={() => reject(t)}><X /> Reject</Button>
          </div>
        ) : t.status === "Approved" && t.type === "Temporary" && !t.reverted ? (
          <Button size="sm" variant="outline" onClick={() => revert(t)}><Undo2 /> Revert</Button>
        ) : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="Staff transfers"
        description="Branch transfer requests. Approving a request moves the staff member to the new branch."
        actions={<Button asChild><Link href="/staff-transfer/new"><Plus /> Request transfer</Link></Button>}
      />
      <Card>
        <DataTable
          columns={columns}
          rows={rows}
          name="staff-transfers"
          getRowId={(t) => t.id}
          toolbar={<Select value={status} onValueChange={setStatus} placeholder="All status" options={["Pending", "Approved", "Rejected"].map((v) => ({ value: v, label: v }))} className="w-40" aria-label="Filter by status" />}
          empty={
            <EmptyState
              icon={ArrowRightLeft}
              title={all.length ? "No requests match this status" : "No transfer requests yet"}
              description={all.length ? undefined : "Request a transfer to move a staff member between branches."}
              action={all.length ? undefined : <Button asChild><Link href="/staff-transfer/new"><Plus /> Request transfer</Link></Button>}
            />
          }
        />
      </Card>
    </>
  );
}
