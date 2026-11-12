"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarOff, Plus, Scale, X } from "lucide-react";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import { dshort, dshow } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/badge";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { useConfirm } from "@/components/ui/confirm";
import { alloc, cancelLeave, leaveTypesOf, leavesOf, myStaffId, pending, typeName, used } from "../lib/leave";
import type { Leave } from "../lib/types";

export function LeavePage() {
  const db = useData();
  const confirm = useConfirm();
  const [balance, setBalance] = React.useState(false);
  const me = myStaffId(db);
  const mine = leavesOf(db).filter((l) => l.staffId === me).sort((a, b) => b.from.localeCompare(a.from));

  const cancel = async (l: Leave) => {
    if (!(await confirm({ title: "Cancel this leave application?", description: `${typeName(db, l.typeId)}, ${dshow(l.from)} to ${dshow(l.to)}`, confirmLabel: "Cancel application", cancelLabel: "Keep", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => cancelLeave(d, l.id)), "Leave application cancelled");
  };

  const columns: Column<Leave>[] = [
    { id: "type", header: "Type", accessor: (l) => typeName(db, l.typeId), sortable: true },
    { id: "from", header: "From", accessor: (l) => l.from, cell: (l) => dshow(l.from), exportValue: (l) => dshow(l.from), sortable: true },
    { id: "to", header: "To", accessor: (l) => l.to, cell: (l) => dshow(l.to), exportValue: (l) => dshow(l.to) },
    { id: "days", header: "Days", accessor: (l) => l.days, align: "right", className: "tabular", sortable: true },
    { id: "reason", header: "Reason", accessor: (l) => l.reason, className: "max-w-64 truncate" },
    { id: "status", header: "Status", accessor: (l) => l.status, cell: (l) => <StatusBadge status={l.status} /> },
    { id: "applied", header: "Applied", accessor: (l) => l.applied, cell: (l) => dshort(l.applied), exportValue: (l) => dshort(l.applied) },
    { id: "act", header: "", noExport: true, align: "right", cell: (l) => (l.status === "Pending" ? <Button size="sm" variant="outline" onClick={() => cancel(l)}><X /> Cancel</Button> : null) },
  ];

  const year = db.businessDate.slice(0, 4);
  return (
    <>
      <PageHeader
        title="My leave"
        description="Your leave applications and their status."
        actions={
          <>
            <Button variant="outline" onClick={() => setBalance(true)} disabled={!me}><Scale /> My balance</Button>
            <Button asChild><Link href="/leave/apply"><Plus /> Apply for leave</Link></Button>
          </>
        }
      />
      {!me && (
        <Alert tone="warning" title="Your user is not linked to a staff record">
          Leave is recorded against the staff member whose name matches the signed-in user. Add yourself under Staff first.
        </Alert>
      )}
      {me ? (
        <Card>
          <DataTable
            columns={columns}
            rows={mine}
            name="my-leaves"
            getRowId={(l) => l.id}
            empty={<EmptyState icon={CalendarOff} title="No leave applications yet" action={<Button asChild><Link href="/leave/apply"><Plus /> Apply for leave</Link></Button>} />}
          />
        </Card>
      ) : null}
      <Dialog open={balance} onOpenChange={setBalance}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>My leave balance — {year}</DialogTitle>
            <DialogDescription>Available = allocated minus used minus pending.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="py-2 font-medium">Type</th>
                    <th className="py-2 text-right font-medium">Allocated</th>
                    <th className="py-2 text-right font-medium">Used</th>
                    <th className="py-2 text-right font-medium">Pending</th>
                    <th className="py-2 text-right font-medium">Available</th>
                  </tr>
                </thead>
                <tbody>
                  {leaveTypesOf(db).filter((t) => t.active).map((t) => {
                    const a = alloc(db, me, t.id, year), u = used(db, me, t.id, year), p = pending(db, me, t.id, year);
                    return (
                      <tr key={t.id} className="border-b border-border last:border-0">
                        <td className="py-2">{t.name}</td>
                        <td className="tabular py-2 text-right">{a}</td>
                        <td className="tabular py-2 text-right">{u}</td>
                        <td className="tabular py-2 text-right">{p}</td>
                        <td className="tabular py-2 text-right font-semibold">{a - u - p}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button onClick={() => setBalance(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
