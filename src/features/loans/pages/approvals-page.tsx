"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CheckCircle2, Inbox } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { FREQ, memberName } from "@/lib/engine";
import { approveRequest, requestsOf, type LoanRequest } from "@/lib/domain/loan-requests";
import { dshort, inr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { RejectDialog } from "../components/loan-dialogs";

export function ApprovalsPage() {
  const db = useData();
  const confirm = useConfirm();
  const [rejecting, setRejecting] = React.useState<LoanRequest | null>(null);
  const pending = requestsOf(db).filter((r) => r.status === "Pending");

  const approve = async (r: LoanRequest) => {
    const ok = await confirm({ title: "Approve loan", description: `Approve ${r.no} for ${memberName(db, r.memberId)} (${inr(r.amount)}) and activate it for disbursement?`, confirmLabel: "Approve" });
    if (ok && run(() => useDB.getState().update((d) => approveRequest(d, r.id).id))) toast.success(`MFI loan ${r.no} approved. Cash can now be disbursed.`);
  };

  const columns: Column<LoanRequest>[] = [
    {
      id: "no", header: "Loan no", accessor: (r) => r.no,
      cell: (r) => <span className="flex items-center gap-2"><Link href={`/loans/${r.id}`} className="font-medium text-primary hover:underline">{r.no}</Link>{r.topupOf && <Badge tone="info">Top-up</Badge>}</span>,
    },
    { id: "member", header: "Member", accessor: (r) => memberName(db, r.memberId) },
    { id: "amount", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "emi", header: "EMI", align: "right", accessor: (r) => r.emi, cell: (r) => inr(r.emi) },
    { id: "tenure", header: "Tenure", accessor: (r) => r.tenure, cell: (r) => `${r.tenure} ${FREQ[r.freq].label}s` },
    { id: "by", header: "Submitted", accessor: (r) => r.createdOn ?? "", cell: (r) => `${dshort(r.createdOn)} · ${r.createdBy ?? ""}` },
    {
      id: "act", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button asChild size="sm" variant="outline"><Link href={`/loans/${r.id}`}>View</Link></Button>
          <Button size="sm" onClick={() => approve(r)}>Approve</Button>
          <Button size="sm" variant="outline" className="text-danger hover:text-danger" onClick={() => setRejecting(r)}>Reject</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Approval inbox" description="New MFI loan requests waiting for a decision. Approved loans move to Bulk Disbursement." />
      {pending.length === 0 ? (
        <Card>
          <EmptyState
            icon={CheckCircle2}
            title="All clear: nothing awaiting your approval"
            description="New loan requests appear here until they are approved or rejected."
            action={<Button asChild variant="outline"><Link href="/loans/bulk-disburse"><Inbox /> Go to bulk disbursement</Link></Button>}
          />
        </Card>
      ) : (
        <>
          <h2 className="mb-2 text-[15px] font-semibold">Loan requests ({pending.length})</h2>
          <DataTable name="pending-loans" columns={columns} rows={pending} getRowId={(r) => r.id} searchable={false} />
        </>
      )}
      <RejectDialog request={rejecting} onClose={() => setRejecting(null)} />
    </>
  );
}
