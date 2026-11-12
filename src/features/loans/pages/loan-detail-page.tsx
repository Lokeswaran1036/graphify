"use client";

import { requestVoid } from "@/lib/domain/approvals";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Ban, CalendarClock, CalendarCog, CheckCircle2, Clock3, FileSearch, FileSignature, FileStack, FileText, FileX, Hourglass, Pencil, Printer, ReceiptText, ShieldCheck, WalletCards, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { Payment, ScheduleRow } from "@/lib/types";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { FREQ, groupName, instDone, instOwed, loanStats, memberOf, staffName } from "@/lib/engine";
import { voidLoan, loanCycle } from "@/lib/domain/loan-ops";
import { anyLoan, approveRequest, isRequest, type LoanRequest } from "@/lib/domain/loan-requests";
import { printDocument } from "@/lib/print";
import { dshort, dshow, inr, inr2, num } from "@/lib/utils";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { DocumentPanel } from "../components/document-panel";
import { AmendDialog, EmiDateDialog, LedgerCheckDialog, RejectDialog } from "../components/loan-dialogs";
import { LoanStatusBadge } from "../components/loan-status-badge";
import { PACKET_CSS, classicAgreementHtml, classicCardHtml, documentPacket, loanCardHtml, mandateHtml, overdueNoticeHtml, productName } from "../lib/documents";
import { rateLabel } from "../lib/options";

const MODEL_LABEL = { Standard: "Standard", Cut: "Cut (upfront)", Front: "Front-loaded" } as const;

export function LoanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const loan = anyLoan(db, id);
  if (!loan) {
    return (
      <>
        <PageHeader title="Loan" backHref="/loans" />
        <Card><EmptyState icon={FileX} title="Loan not found" description="This loan does not exist or was removed." action={<Button asChild variant="outline"><Link href="/loans">Back to the loan book</Link></Button>} /></Card>
      </>
    );
  }
  return <LoanDetail loan={loan} />;
}

function LoanDetail({ loan }: { loan: LoanRequest }) {
  const db = useData();
  const confirm = useConfirm();
  const [voidAsk, setVoidAsk] = React.useState(false);
  const submitted = useSearchParams().get("submitted") === "1";
  const [docsOpen, setDocsOpen] = React.useState(false);
  const [emiKind, setEmiKind] = React.useState<"shift" | "change" | null>(null);
  const [amendOpen, setAmendOpen] = React.useState(false);
  const [ledgerOpen, setLedgerOpen] = React.useState(false);
  const [rejecting, setRejecting] = React.useState<LoanRequest | null>(null);

  const req = isRequest(db, loan);
  const active = loan.status === "Active";
  const member = memberOf(db, loan.memberId);
  const s = loanStats(db, loan);
  const pays = db.payments.filter((p) => p.loanId === loan.id).sort((a, b) => b.date.localeCompare(a.date) || b.receipt.localeCompare(a.receipt));
  const paid = { p: pays.reduce((a, x) => a + x.principal, 0), i: pays.reduce((a, x) => a + x.interest, 0), pen: pays.reduce((a, x) => a + x.penalty, 0) };
  const today = db.businessDate;
  const print = (title: string, html: string) => printDocument(db, title, html, PACKET_CSS);

  const approve = async () => {
    const ok = await confirm({ title: "Approve loan", description: "Approve this loan and activate it for disbursement?", confirmLabel: "Approve" });
    if (!ok) return;
    if (run(() => useDB.getState().update((d) => approveRequest(d, loan.id).id))) toast.success(`MFI loan ${loan.no} approved. Cash can now be disbursed.`);
  };
  const doVoid = async () => {
    if (db.policy.voidNeedsApproval) return setVoidAsk(true); // maker-checker: a reason dialog, then an approval request
    const ok = await confirm({
      title: "Void disbursement", tone: "danger", confirmLabel: "Void loan",
      description: `The net amount ${inr2(loan.netDisb)} returns to the account(s) it was paid from. Voiding is only possible while no payment has been collected.`,
    });
    if (ok) run(() => useDB.getState().update((d) => voidLoan(d, loan.id)), "Loan voided");
  };
  const notice = () => {
    const html = overdueNoticeHtml(db, loan);
    if (!html) return toast.warning("No overdue amount on this loan: no notice needed");
    print(`Overdue notice — ${loan.no}`, html);
  };

  const scheduleCols: Column<ScheduleRow>[] = [
    { id: "n", header: "#", accessor: (r) => r.n },
    { id: "due", header: "Due date", accessor: (r) => r.due, cell: (r) => dshow(r.due) },
    { id: "p", header: "Principal", align: "right", accessor: (r) => r.principal, cell: (r) => inr(r.principal) },
    { id: "i", header: "Interest", align: "right", accessor: (r) => r.interest, cell: (r) => inr(r.interest) },
    { id: "t", header: "Total", align: "right", accessor: (r) => r.total, cell: (r) => inr(r.total) },
    { id: "paid", header: "Paid", align: "right", accessor: (r) => r.paidP + r.paidI, cell: (r) => (r.paidP + r.paidI ? inr(r.paidP + r.paidI) : "—") },
    { id: "bal", header: "Balance after", align: "right", accessor: (r) => loan.schedule.slice(r.n).reduce((a, x) => a + x.principal, 0), cell: (r) => inr(loan.schedule.slice(r.n).reduce((a, x) => a + x.principal, 0)) },
    {
      id: "st", header: "Status", exportValue: (r) => scheduleStatus(r),
      accessor: (r) => scheduleStatus(r),
      cell: (r) => { const st = scheduleStatus(r); return <Badge tone={st === "Paid" ? "success" : st === "Overdue" ? "danger" : st === "Partial" ? "warning" : "neutral"} dot>{st}</Badge>; },
    },
  ];
  function scheduleStatus(r: ScheduleRow) {
    if (instDone(r)) return "Paid";
    if (!req && r.due < today) return "Overdue";
    return r.paidP + r.paidI ? "Partial" : "Pending";
  }
  const payCols: Column<Payment>[] = [
    { id: "rc", header: "Receipt no", accessor: (r) => r.receipt },
    { id: "d", header: "Collection date", accessor: (r) => r.date, cell: (r) => dshort(r.date) },
    { id: "ty", header: "Type", accessor: (r) => r.type },
    { id: "p", header: "Principal", align: "right", accessor: (r) => r.principal, cell: (r) => inr(r.principal) },
    { id: "i", header: "Interest", align: "right", accessor: (r) => r.interest, cell: (r) => inr(r.interest) },
    { id: "pe", header: "Penalty", align: "right", accessor: (r) => r.penalty, cell: (r) => inr(r.penalty) },
    { id: "t", header: "Total", align: "right", accessor: (r) => r.total, cell: (r) => <b>{inr(r.total)}</b> },
    { id: "m", header: "Mode", accessor: (r) => r.mode },
  ];

  const details: [string, React.ReactNode][] = [
    ["Scheme", productName(db, loan)], ["Loan type", "MFI Loan"], ["Lending mode", loan.type || "Individual"], ["Group", loan.groupId ? groupName(db, loan.groupId) : "—"],
    ["Purpose", loan.purpose], ["Interest rate", `${rateLabel(loan.rate, loan.freq)} (${loan.method}) = ${num(loan.rate).toFixed(2)}% p.a.`], ["EMI frequency", loan.freq],
    ["EMI amount", inr(loan.emi)], ["Tenure", `${loan.tenure} ${FREQ[loan.freq].label}s`], ["Moratorium", `${loan.mor || 0} months`], ["Interest model", MODEL_LABEL[loan.model]],
    ["Loan date", dshow(loan.loanDate)], ["Disbursement", dshow(loan.disbDate)], ["First EMI", dshow(loan.firstEmi)], ["Maturity", dshow(loan.schedule[loan.schedule.length - 1].due)],
    ["Processing fee", inr(loan.pf)], ["Insurance", inr(loan.ins)], ["Document charge", inr(loan.doc || 0)], ["GST on fees", inr(loan.gst || 0)], ["Net disbursed", inr(loan.netDisb)],
    ["Pre-closure charge", `${loan.preclosePct || 0}% · lock-in ${loan.lockIn || 0} days`], ["Savings with EMI", loan.savingsEmi ? inr(loan.savingsEmi) : "—"],
    ["Co-borrower(s)", (loan.coIds ?? []).map((c) => memberOf(db, c)?.name).filter(Boolean).join(", ") || "—"], ["Field agent", staffName(db, loan.agentId)],
  ];
  const summary: [string, React.ReactNode][] = [
    ["Principal paid", inr(paid.p)], ["Interest paid", inr(paid.i)], ["Penalty paid", inr(paid.pen)], ["Total paid", inr(paid.p + paid.i + paid.pen)], ["Accrued interest", inr(s.outInt)],
    ["Total interest", inr(loan.totalInterest)], ["Last payment", pays[0] ? dshow(pays[0].date) : "—"],
  ];
  const topupOf = loan.topupOf ? anyLoan(db, loan.topupOf) : undefined;
  const batch = loan.batchId ? (db.loanBatches ?? []).find((b: { id: string }) => b.id === loan.batchId) : undefined;

  return (
    <>
      <PageHeader
        title={loan.no}
        backHref="/loans"
        meta={<><Badge tone="info">Cycle {loanCycle(db, loan)}</Badge><LoanStatusBadge status={loan.status} /></>}
        description={member && <><Link href={`/members/${member.id}`} className="font-medium text-foreground hover:text-primary hover:underline">{member.name}</Link> · {member.mobile}</>}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => print(`Loan Card — ${loan.no}`, loanCardHtml(db, loan))}><FileText /> Loan card</Button>
            <Button variant="outline" size="sm" onClick={() => print(`Loan Card — ${loan.no}`, classicCardHtml(db, loan))}><FileText /> Card (classic)</Button>
            <Button variant="outline" size="sm" onClick={() => print(`Loan agreement — ${loan.no}`, documentPacket(db, loan, ["agr"], "en"))}><FileSignature /> Agreement</Button>
            <Button variant="outline" size="sm" onClick={() => print(`Loan Agreement — ${loan.no}`, classicAgreementHtml(db, loan))}><FileSignature /> Agreement (classic)</Button>
            <Button variant={docsOpen ? "secondary" : "outline"} size="sm" onClick={() => setDocsOpen((o) => !o)}><FileStack /> Loan documents</Button>
            <Button variant="outline" size="sm" onClick={notice}><Printer /> Notices</Button>
            <Button variant="outline" size="sm" onClick={() => setLedgerOpen(true)}><FileSearch /> Ledger check</Button>
            <Button variant="outline" size="sm" onClick={() => print(`eMandate / NACH form — ${loan.no}`, mandateHtml(db, loan))}><ShieldCheck /> eMandate</Button>
          </>
        }
      />

      {submitted && <Alert tone="success" className="mb-5" title="Loan request submitted for approval">Approve it under Approvals, then disburse it from Bulk Disbursement.</Alert>}

      {loan.status === "Pending" && (
        <Banner tone="warning" icon={Hourglass} title="Pending approval" text="This loan application is awaiting manager approval before disbursement.">
          <Button variant="outline" size="sm" asChild><Link href={`/loans/${loan.id}/edit`}><Pencil /> Edit terms</Link></Button>
          <Button size="sm" onClick={approve}><CheckCircle2 /> Approve</Button>
          <Button variant="destructive" size="sm" onClick={() => setRejecting(loan)}><XCircle /> Reject</Button>
        </Banner>
      )}
      {loan.status === "Approved" && (
        <Banner tone="info" icon={Clock3} title="Approved: awaiting disbursement" text="The loan is approved but the cash has not been paid out yet. Disburse it to activate the loan and start collections.">
          <Button size="sm" asChild><Link href={`/loans/bulk-disburse?l=${loan.id}`}>Go to disbursement</Link></Button>
        </Banner>
      )}
      {loan.status === "Rejected" && (
        <Banner tone="danger" icon={XCircle} title="Rejected" text={`${loan.rejectReason ?? ""}${loan.rejectedBy ? ` — by ${loan.rejectedBy}` : ""}`} />
      )}

      {docsOpen && <DocumentPanel loan={loan} onClose={() => setDocsOpen(false)} />}

      {active && (
        <div className="actions-row mb-5 flex flex-wrap gap-2">
          <Button asChild><Link href={`/loans/${loan.id}/pay`}><WalletCards /> Record payment</Link></Button>
          {s.overdue > 0 && <Button asChild variant="outline"><Link href={`/loans/${loan.id}/pay?od=1`}>Pay overdue ({s.odDays}d)</Link></Button>}
          <Button asChild variant="outline"><Link href={`/loans/${loan.id}/pay?adv=1`}>Collect advance</Link></Button>
          <Button asChild variant="outline"><Link href={`/loans/${loan.id}/foreclose`}>Close loan</Link></Button>
          <Button variant="outline" onClick={() => setEmiKind("shift")}><CalendarClock /> Reschedule</Button>
          <Button variant="outline" onClick={() => setEmiKind("change")}><CalendarCog /> Change EMI date</Button>
          <Button variant="outline" onClick={() => setAmendOpen(true)}><Pencil /> Amend loan</Button>
          {db.policy.loanVoid && <Button variant="outline" className="text-danger hover:text-danger" onClick={doVoid}><Ban /> Void disbursement</Button>}
        </div>
      )}

      <Grid cols={5} className="mb-5">
        <StatCard label="Loan amount" value={inr(loan.amount)} />
        <StatCard label="Outstanding" tone="primary" value={inr(s.out)} />
        <StatCard label="EMIs paid" value={`${req ? 0 : s.paidCnt} / ${s.total}`} sub={`${req ? 0 : s.overdueCnt} overdue`} />
        <StatCard label="Next EMI" value={s.next ? inr(instOwed(s.next)) : "—"} sub={s.next ? dshow(s.next.due) : undefined} />
        <StatCard label="Overdue days" tone={active && s.odDays ? "danger" : "default"} value={active ? s.odDays : 0} />
      </Grid>

      <Grid cols={2} className="mb-5">
        <Card>
          <CardHeader title="Loan details" />
          <CardContent>{details.map(([k, v]) => <KV key={k} label={k}>{v}</KV>)}</CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader title="Payment summary" />
          <CardContent>
            {summary.map(([k, v]) => <KV key={k} label={k}>{v}</KV>)}
            {loan.disbBatch && <KV label="Disbursement batch">{loan.disbBatch}</KV>}
            {batch && <KV label="Group batch"><Link href={`/loans/group-batches/${batch.id}`} className="text-primary hover:underline">{batch.no}</Link></KV>}
            {topupOf && <KV label="Top-up of"><Link href={`/loans/${topupOf.id}`} className="text-primary hover:underline">{topupOf.no}</Link></KV>}
          </CardContent>
        </Card>
      </Grid>

      <div className="mb-5">
        <h2 className="mb-2 text-[15px] font-semibold">EMI schedule</h2>
        <DataTable
          name={`${loan.no}-schedule`}
          columns={scheduleCols}
          rows={loan.schedule}
          searchable={false}
          pageSize={50}
          getRowId={(r) => String(r.n)}
          rowClassName={(r) => (!req && !instDone(r) && r.due < today ? "bg-danger-soft/40" : undefined)}
        />
      </div>

      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Payment history</h2>
          {active && <Button asChild size="sm"><Link href={`/loans/${loan.id}/pay`}><ReceiptText /> Record payment</Link></Button>}
        </div>
        <DataTable
          name={`${loan.no}-payments`}
          columns={payCols}
          rows={pays}
          searchable={false}
          getRowId={(r) => r.id}
          empty={<EmptyState icon={ReceiptText} title="No payments yet" description={active ? "Recorded payments and receipts will be listed here." : "This loan has no recorded payments."} />}
        />
      </div>

      <EmiDateDialog loan={loan} kind={emiKind} onClose={() => setEmiKind(null)} />
      <AmendDialog loan={loan} open={amendOpen} onClose={() => setAmendOpen(false)} />
      <LedgerCheckDialog loan={loan} open={ledgerOpen} onClose={() => setLedgerOpen(false)} />
      <RejectDialog request={rejecting} onClose={() => setRejecting(null)} />
      <ReasonDialog
        open={voidAsk}
        onClose={() => setVoidAsk(false)}
        title={`Request void of ${loan.no}`}
        description="The accounting policy needs a second approver. The cash is returned only once the request is approved under Pending Approvals."
        label="Reason for the void"
        confirmLabel="Send for approval"
        tone="danger"
        onSubmit={(reason) => run(() => useDB.getState().update((d) => (requestVoid(d, loan.id, reason), true)), "Void request sent for approval") === true}
      />
    </>
  );
}

function Banner({ tone, icon: Icon, title, text, children }: { tone: "warning" | "info" | "danger"; icon: React.ComponentType<{ className?: string }>; title: string; text: string; children?: React.ReactNode }) {
  const cls = { warning: "border-l-warning bg-warning-soft/50", info: "border-l-info bg-info-soft/60", danger: "border-l-danger bg-danger-soft/50" }[tone];
  const ic = { warning: "text-warning", info: "text-info", danger: "text-danger" }[tone];
  return (
    <div className={`mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-border border-l-4 px-4 py-3 ${cls}`}>
      <Icon className={`size-5 shrink-0 ${ic}`} />
      <div className="min-w-0 flex-1 text-sm"><b>{title}</b> <span className="text-muted-foreground">{text}</span></div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
