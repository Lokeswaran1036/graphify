"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Ban, CheckCircle2, ClipboardCheck, History, Landmark } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { memberName } from "@/lib/engine";
import { approveRequest, requestsOf, type LoanRequest } from "@/lib/domain/loan-requests";
import { canDecide, decideVoid, pendingVoids, voidRequestsOf } from "@/lib/domain/approvals";
import type { VoidRequest } from "@/lib/types";
import { dshow, inr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { Segmented } from "@/components/ui/menu";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { RejectDialog } from "@/features/loans/components/loan-dialogs";

type Tab = "Pending" | "Loans" | "Voids" | "History";
const day = (iso?: string) => (iso ? dshow(iso.slice(0, 10)) : "—");

type Row =
  | { kind: "loan"; id: string; ref: string; member: string; detail: string; amount: number; by: string; at: string; loan: LoanRequest }
  | { kind: "void"; id: string; ref: string; member: string; detail: string; amount: number; by: string; at: string; req: VoidRequest };

export function ApprovalsHubPage() {
  const db = useData();
  const confirm = useConfirm();
  const [tab, setTab] = React.useState<Tab>("Pending");
  const [rejectLoan, setRejectLoan] = React.useState<LoanRequest | null>(null);
  const [rejectVoid, setRejectVoid] = React.useState<VoidRequest | null>(null);

  const loans = requestsOf(db).filter((r) => r.status === "Pending");
  const voids = pendingVoids(db);

  const rows: Row[] = [
    ...loans.map((l): Row => ({ kind: "loan", id: l.id, ref: l.no, member: memberName(db, l.memberId), detail: "Loan application", amount: l.amount, by: l.createdBy ?? "", at: l.createdOn ?? "", loan: l })),
    ...voids.map((r): Row => ({ kind: "void", id: r.id, ref: r.loanNo, member: memberName(db, r.memberId), detail: `Void: ${r.reason}`, amount: r.amount, by: r.by, at: r.at, req: r })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  const shown = rows.filter((r) => tab === "Pending" || (tab === "Loans" ? r.kind === "loan" : r.kind === "void"));

  const approveLoan = async (l: LoanRequest) => {
    if (!(await confirm({ title: "Approve loan", description: `Approve ${l.no} for ${memberName(db, l.memberId)} (${inr(l.amount)}) and release it for disbursement?`, confirmLabel: "Approve" }))) return;
    if (run(() => useDB.getState().update((d) => approveRequest(d, l.id).id))) toast.success(`Loan ${l.no} approved. Cash can now be disbursed.`);
  };
  const approveVoid = async (r: VoidRequest) => {
    const can = canDecide(db, r);
    if (!can.ok) return void toast.error(can.why ?? "You cannot decide this request");
    const note = can.selfApproval ? "\n\nYou raised this request and no other approver exists, so you are approving your own request." : "";
    if (!(await confirm({ title: `Void ${r.loanNo}?`, description: `${inr(r.amount)} returns to the account it was paid from and the loan is cancelled. This cannot be undone.${note}`, confirmLabel: "Approve void", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => decideVoid(d, r.id, true, "")), `${r.loanNo} voided`);
  };

  const columns: Column<Row>[] = [
    {
      id: "type", header: "Type", accessor: (r) => r.kind,
      cell: (r) => (r.kind === "loan" ? <Badge tone="primary">Loan application</Badge> : <Badge tone="danger">Void disbursement</Badge>),
    },
    {
      id: "ref", header: "Reference", accessor: (r) => r.ref,
      cell: (r) => <Link href={`/loans/${r.kind === "loan" ? r.id : r.req.loanId}`} className="font-medium text-primary hover:underline">{r.ref}</Link>,
    },
    { id: "member", header: "Member", accessor: (r) => r.member },
    { id: "detail", header: "Detail", accessor: (r) => r.detail, cell: (r) => <span className="line-clamp-2 max-w-[22rem] text-[13px]">{r.detail}</span> },
    { id: "amount", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "by", header: "Requested by", accessor: (r) => r.by, cell: (r) => `${r.by || "—"} · ${day(r.at)}` },
    {
      id: "act", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) =>
        r.kind === "loan" ? (
          <div className="flex justify-end gap-1.5">
            <Button size="sm" onClick={() => approveLoan(r.loan)}>Approve</Button>
            <Button size="sm" variant="outline" className="text-danger hover:text-danger" onClick={() => setRejectLoan(r.loan)}>Reject</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-1.5">
            <Button size="sm" onClick={() => approveVoid(r.req)}>Approve</Button>
            <Button size="sm" variant="outline" className="text-danger hover:text-danger" onClick={() => setRejectVoid(r.req)}>Reject</Button>
          </div>
        ),
    },
  ];

  const history = [
    ...requestsOf(db).filter((r) => r.status === "Approved" || r.status === "Rejected" || r.approvedBy).map((l) => ({ id: "l" + l.id, type: "Loan application", ref: l.no, member: memberName(db, l.memberId), amount: l.amount, outcome: l.status === "Rejected" ? "Rejected" : "Approved", by: l.status === "Rejected" ? (l.rejectedBy ?? "") : (l.approvedBy ?? ""), at: l.status === "Rejected" ? "" : (l.approvedOn ?? ""), note: l.rejectReason ?? "" })),
    ...voidRequestsOf(db).filter((r) => r.status !== "Pending").map((r) => ({ id: "v" + r.id, type: "Void disbursement", ref: r.loanNo, member: memberName(db, r.memberId), amount: r.amount, outcome: r.status, by: r.decidedBy ?? "", at: r.decidedAt ?? "", note: r.note ? r.note : r.reason })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  const histCols: Column<(typeof history)[number]>[] = [
    { id: "type", header: "Type", accessor: (r) => r.type },
    { id: "ref", header: "Reference", accessor: (r) => r.ref },
    { id: "member", header: "Member", accessor: (r) => r.member },
    { id: "amount", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "outcome", header: "Outcome", accessor: (r) => r.outcome, cell: (r) => <Badge tone={r.outcome === "Rejected" ? "danger" : "success"}>{r.outcome}</Badge> },
    { id: "by", header: "Decided by", accessor: (r) => r.by, cell: (r) => `${r.by || "—"}${r.at ? " · " + day(r.at) : ""}` },
    { id: "note", header: "Note", accessor: (r) => r.note, cell: (r) => <span className="line-clamp-2 text-[13px] text-muted-foreground">{r.note || "—"}</span> },
  ];

  return (
    <>
      <PageHeader title="Pending Approvals" description="Requests that need a second person before they take effect: loan applications and loan voids." />
      <Grid cols={4} className="mb-5">
        <StatCard label="Waiting for you" value={rows.length} icon={ClipboardCheck} tone={rows.length ? "warning" : "default"} sub={rows.length ? "Review below" : "All clear"} />
        <StatCard label="Loan applications" value={loans.length} icon={Landmark} href="/loans/approvals" sub="Open the loan inbox" />
        <StatCard label="Void requests" value={voids.length} icon={Ban} sub={db.policy.voidNeedsApproval ? "Approval required by policy" : "Policy: voids are immediate"} />
        <StatCard label="Decided" value={history.length} icon={History} sub="In the history tab" />
      </Grid>

      <div className="mb-4">
        <Segmented<Tab> value={tab} onChange={setTab} options={[{ value: "Pending", label: `All pending (${rows.length})` }, { value: "Loans", label: `Loans (${loans.length})` }, { value: "Voids", label: `Voids (${voids.length})` }, { value: "History", label: "History" }]} />
      </div>

      {tab === "History" ? (
        history.length ? (
          <Card><CardContent className="pt-4"><DataTable name="approval-history" columns={histCols} rows={history} getRowId={(r) => r.id} /></CardContent></Card>
        ) : (
          <Card><EmptyState icon={History} title="No decisions yet" description="Approved and rejected requests are listed here." /></Card>
        )
      ) : shown.length ? (
        <DataTable name="pending-approvals" columns={columns} rows={shown} getRowId={(r) => r.kind + r.id} searchable={false} />
      ) : (
        <Card><EmptyState icon={CheckCircle2} title="Nothing is waiting for approval" description="New loan applications and void requests appear here until someone decides them." /></Card>
      )}

      <RejectDialog request={rejectLoan} onClose={() => setRejectLoan(null)} />
      <ReasonDialog
        open={!!rejectVoid}
        onClose={() => setRejectVoid(null)}
        title={`Reject void of ${rejectVoid?.loanNo ?? ""}`}
        description="The loan stays active. The reason is kept on the request."
        label="Reason for rejecting"
        confirmLabel="Reject void"
        tone="danger"
        onSubmit={(reason) => run(() => useDB.getState().update((d) => (decideVoid(d, rejectVoid!.id, false, reason), true)), "Void request rejected") === true}
      />
    </>
  );
}
