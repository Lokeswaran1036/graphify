"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Banknote, Check, Printer, Save, X } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { groupName, memberName, memberOf, staffName } from "@/lib/engine";
import { calcFull, type LoanRequest } from "@/lib/domain/loan-requests";
import { escapeHtml, printDocument } from "@/lib/print";
import { dshort, dshow, inr, inr2, num } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { LoanStatusBadge } from "@/features/loans/components/loan-status-badge";
import { SchedulePreview } from "@/features/loans/components/schedule-preview";
import { BatchStatusBadge } from "../components/batch-status-badge";
import { NotFound, NumField } from "../components/form-bits";
import {
  approveBatch, batchRequests, batchStatus, batchTermsOf, batchTermsPricing, batchesOf, checkBatchTerms, rejectBatch, saveBatchTerms, type BatchTermsForm, type GroupBatch,
} from "../lib/batch";

export function BatchDetailPage({ id }: { id: string }) {
  const db = useData();
  const b = batchesOf(db).find((x) => x.id === id);
  if (!b) return <NotFound what="Batch" href="/loans/group-batches" label="Back to batches" />;
  const rs = batchRequests(db, b);
  if (!rs.length) return <NotFound what="Loans of this batch" href="/loans/group-batches" label="Back to batches" />;
  return <BatchView batch={b} requests={rs} />;
}

function indexHtml(db: ReturnType<typeof useData>, b: GroupBatch, rs: LoanRequest[], status: string) {
  const r0 = rs[0];
  const rows = rs.map((r, i) =>
    `<tr><td>${i + 1}</td><td>${escapeHtml(r.no)}</td><td>${escapeHtml(memberName(db, r.memberId))}</td><td>${escapeHtml(memberOf(db, r.memberId)?.mobile)}</td><td class="r">${inr2(r.amount)}</td><td>${r.tenure}</td><td class="r">${inr2(r.emi)}</td><td>${dshort(r.disbDate)}</td><td style="width:120px"></td></tr>`).join("");
  const sign = ["FDO: Field Officer", "Branch Manager", "Group Leader"].map((n) => `<td style="border:0;text-align:center;padding-top:30px">______________________<br><span style="font-size:10px">${escapeHtml(n)}</span></td>`).join("");
  return (
    `<p><b>Batch:</b> ${escapeHtml(b.no)} &nbsp; <b>Group:</b> ${escapeHtml(groupName(db, b.groupId))} &nbsp; <b>Field Officer:</b> ${escapeHtml(staffName(db, b.agentId))} &nbsp; <b>Status:</b> ${escapeHtml(status)}</p>` +
    `<p>Loan date ${dshow(r0.loanDate)} · Disbursement ${dshow(r0.disbDate)} · First EMI ${dshow(r0.firstEmi)} · ${r0.freq} · ${r0.tenure} instalments</p>` +
    `<table><tr><th>S.No</th><th>Loan No</th><th>Member Name</th><th>Mobile</th><th class="r">Loan Amount</th><th>Tenure</th><th class="r">EMI</th><th>Disb. Date</th><th>Signature / Thumb</th></tr>${rows}` +
    `<tr><th colspan="4">Total: ${rs.length} member(s)</th><th class="r">${inr2(rs.reduce((a, r) => a + r.amount, 0))}</th><th></th><th class="r">${inr2(rs.reduce((a, r) => a + r.emi, 0))}</th><th colspan="2"></th></tr></table>` +
    `<table style="margin-top:46px"><tr>${sign}</tr></table>`
  );
}

function BatchView({ batch: b, requests: rs }: { batch: GroupBatch; requests: LoanRequest[] }) {
  const db = useData();
  const confirm = useConfirm();
  const status = batchStatus(db, b);
  const pending = status === "PendingReview";
  const r0 = rs[0];
  const [t, setT] = React.useState<BatchTermsForm>(() => batchTermsOf(r0, b));
  const [preview, setPreview] = React.useState(false);
  const [remark, setRemark] = React.useState("");
  const [rejecting, setRejecting] = React.useState(false);
  const set = (k: keyof BatchTermsForm, v: string) => { setT((s) => ({ ...s, [k]: v })); setPreview(false); };
  const problem = checkBatchTerms(db, r0, t);
  const quote = React.useMemo(() => calcFull(db, batchTermsPricing(r0, t)), [db, r0, t]);
  const pendingCount = rs.filter((r) => r.status === "Pending").length;

  const save = () => {
    const n = run(() => useDB.getState().update((d) => saveBatchTerms(d, b.id, t)));
    if (n) toast.success(`Terms saved for ${n} member loan(s)`);
  };
  const approve = async () => {
    if (!(await confirm({ title: "Approve batch", description: `Approve batch ${b.no}? All ${pendingCount} loan(s) will move to Bulk Disbursement.`, confirmLabel: "Approve" }))) return;
    const n = run(() => useDB.getState().update((d) => approveBatch(d, b.id, remark)));
    if (n) toast.success(`Batch ${b.no} approved. ${n} loan(s) are now in Bulk Disbursement for cash-out.`);
  };

  const columns: Column<LoanRequest>[] = [
    { id: "n", header: "#", accessor: (r) => rs.indexOf(r) + 1, sortable: false },
    { id: "no", header: "Loan no", accessor: (r) => r.no, cell: (r) => <Link href={`/loans/${r.id}`} className="font-medium text-primary hover:underline">{r.no}</Link> },
    { id: "member", header: "Member", accessor: (r) => memberName(db, r.memberId) },
    { id: "code", header: "Code", accessor: (r) => memberOf(db, r.memberId)?.code ?? "" },
    { id: "amount", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "tenure", header: "Tenure", align: "right", accessor: (r) => r.tenure },
    { id: "emi", header: "EMI", align: "right", accessor: (r) => r.emi, cell: (r) => inr(r.emi) },
    { id: "status", header: "Status", accessor: (r) => r.status, cell: (r) => <LoanStatusBadge status={r.status} /> },
  ];
  const live = rs.filter((r) => r.status !== "Rejected");

  return (
    <>
      <PageHeader
        title={`Batch ${b.no}`} backHref="/loans/group-batches" meta={<BatchStatusBadge status={status} />}
        description={`${groupName(db, b.groupId)} · field agent ${staffName(db, b.agentId)} · created ${dshow(b.createdOn)} by ${b.createdBy}`}
        actions={<Button variant="outline" onClick={() => printDocument(db, `Group Loan Index: ${b.no}`, indexHtml(db, b, rs, status))}><Printer /> Print index</Button>}
      />

      {status === "Approved" && (
        <Alert tone="success" className="mb-4">
          <span className="flex flex-wrap items-center gap-3">
            This batch is approved. Disburse the cash from Bulk disbursement.
            <Button asChild size="sm"><Link href="/loans/bulk-disburse"><Banknote /> Go to bulk disbursement</Link></Button>
          </span>
        </Alert>
      )}

      <Card className="mb-4">
        <CardHeader title="Batch terms" description={pending ? `Saving re-applies these terms to all ${pendingCount} pending member loans.` : "Terms are locked once the batch is reviewed."} />
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <NumField label="Loan amount (₹)" required value={t.amount} onChange={(v) => set("amount", v)} disabled={!pending} />
            <NumField label="Interest rate (% p.a.)" required value={t.rate} onChange={(v) => set("rate", v)} disabled={!pending} />
            <NumField label="Tenure (instalments)" required value={t.tenure} onChange={(v) => set("tenure", v)} disabled={!pending} />
            <NumField label="Processing fee (% of loan)" value={t.pf} onChange={(v) => set("pf", v)} disabled={!pending} />
            <Field label="Loan date"><Input type="date" aria-label="Loan date" value={t.loanDate} onChange={(e) => set("loanDate", e.target.value)} disabled={!pending} /></Field>
            <Field label="Disbursement date"><Input type="date" aria-label="Disbursement date" value={t.disbDate} onChange={(e) => set("disbDate", e.target.value)} disabled={!pending} /></Field>
            <Field label="First EMI date"><Input type="date" aria-label="First EMI date" value={t.firstEmi} onChange={(e) => set("firstEmi", e.target.value)} disabled={!pending} /></Field>
            <Field label="Remarks"><Input aria-label="Remarks" value={t.remarks} onChange={(e) => set("remarks", e.target.value)} disabled={!pending} /></Field>
          </div>
          {pending && (
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={save}><Save /> Save changes</Button>
              <Button variant="outline" onClick={() => (problem ? toast.error(problem) : setPreview(true))}>Preview schedule</Button>
              {problem && <span className="text-[13px] text-danger">{problem}</span>}
            </div>
          )}
          {pending && preview && !problem && <SchedulePreview rows={quote.schedule} principal={num(t.amount)} maxHeight="16rem" />}
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader title={`Members in this batch (${rs.length})`} />
        <DataTable
          name={`${b.no}-members`} columns={columns} rows={rs} getRowId={(r) => r.id} searchable={false} compact
          footer={() => ({ member: "Batch total", amount: inr(live.reduce((a, r) => a + r.amount, 0)), emi: inr(live.reduce((a, r) => a + r.emi, 0)) })}
        />
      </Card>

      <Card>
        <CardHeader title="Decision" description={pending ? "You created this batch. Under four-eyes control another Branch Manager or Admin should approve it." : "This batch has already been decided."} />
        <CardContent>
          <div className="mb-4 max-w-md">
            <KV label="Members awaiting a decision">{pendingCount}</KV>
          </div>
          {pending ? (
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Approval remarks" className="w-full max-w-sm"><Input aria-label="Approval remarks" placeholder="Optional" value={remark} onChange={(e) => setRemark(e.target.value)} /></Field>
              <Button onClick={approve}><Check /> Approve batch</Button>
              <Button variant="outline" className="text-danger hover:text-danger" onClick={() => setRejecting(true)}><X /> Reject</Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No further action is available here.</p>
          )}
        </CardContent>
      </Card>
      <RejectBatchDialog batch={rejecting ? b : null} initialReason={remark} onClose={() => setRejecting(false)} />
    </>
  );
}

function RejectBatchDialog({ batch, initialReason, onClose }: { batch: GroupBatch | null; initialReason: string; onClose: () => void }) {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (batch) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- refill the reason field when a batch is selected
      setReason(initialReason);
      setError("");
    }
  }, [batch, initialReason]);
  const submit = () => {
    if (!batch) return;
    if (!reason.trim()) return setError("Enter a reason");
    if (run(() => useDB.getState().update((d) => (rejectBatch(d, batch.id, reason), true)))) {
      toast.warning(`Batch ${batch.no} rejected`);
      onClose();
    }
  };
  return (
    <Dialog open={!!batch} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Reject batch {batch?.no}</DialogTitle>
          <DialogDescription>Every pending loan in the batch is rejected with this reason.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Reason" required error={error}>
            <Textarea autoFocus rows={3} aria-label="Reason" aria-invalid={!!error} value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={submit}>Reject batch</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
