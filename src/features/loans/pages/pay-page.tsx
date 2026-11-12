"use client";

import { backDateFloor } from "@/lib/domain/policy-rules";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { FileX } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { instDone, instOwed, loanStats, memberName, recordPayment } from "@/lib/engine";
import { accountKindsFor, anyLoan } from "@/lib/domain/loan-requests";
import type { Payment, ScheduleRow } from "@/lib/types";
import { dshow, inr, inr2, num } from "@/lib/utils";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { ReceiptDialog } from "../components/receipt-dialog";
import { accountOptions } from "../lib/options";

const TYPES = ["EMI", "Part Payment", "Advance"].map((t) => ({ value: t, label: t }));

export function PayPage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const router = useRouter();
  const [receipt, setReceipt] = React.useState<Payment | null>(null);
  const loan = db.loans.find((l) => l.id === id);
  if (!loan || (loan.status !== "Active" && !receipt)) {
    const any = anyLoan(db, id);
    return (
      <>
        <PageHeader title="Record payment" backHref={any ? `/loans/${id}` : "/loans"} />
        <Card>
          <EmptyState
            icon={FileX}
            title={any ? "This loan is not active" : "Loan not found"}
            description={any ? `Payments can only be recorded on an active loan (this loan is ${any.status.toLowerCase()}).` : "This loan does not exist."}
            action={<Button asChild variant="outline"><Link href={any ? `/loans/${id}` : "/loans"}>{any ? "Back to the loan" : "Back to the loan book"}</Link></Button>}
          />
        </Card>
      </>
    );
  }
  return (
    <>
      <PayForm loanId={loan.id} onPaid={setReceipt} />
      <ReceiptDialog payment={receipt} loanNo={loan.no} onClose={() => router.push(`/loans/${loan.id}`)} />
    </>
  );
}

function PayForm({ loanId, onPaid }: { loanId: string; onPaid: (p: Payment) => void }) {
  const db = useData();
  const params = useSearchParams();
  const loan = db.loans.find((l) => l.id === loanId)!;
  const s = loanStats(db, loan);
  const today = db.businessDate;
  const dueNow = params.get("od") ? s.overdue : s.dueUpTo(today) || (s.next ? instOwed(s.next) : 0);
  const unpaid = loan.schedule.filter((x) => !instDone(x));
  const defaultAccount = db.accounts.find((a) => a.active && a.kind === "Cash")?.id ?? "";

  const [v, setV] = React.useState({ date: today, type: params.get("adv") ? "Advance" : "EMI", amount: String(dueNow), penalty: "0", mode: "Cash", accountId: defaultAccount });
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const set = (p: Partial<typeof v>) => {
    setError("");
    setV((x) => ({ ...x, ...p }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const pay = useDB.getState().update((d) => {
        const l = d.loans.find((x) => x.id === loanId)!;
        const p = recordPayment(d, l, { amount: v.amount, penalty: v.penalty, type: v.type, accountId: v.accountId, date: v.date, mode: v.mode });
        return { ...p };
      });
      toast.success(`Payment recorded · receipt ${pay.receipt}`);
      onPaid(pay);
    } catch (er) {
      const msg = er instanceof Error ? er.message : "Something went wrong. Please try again.";
      setError(msg);
      toast.error(msg);
    }
    setBusy(false);
  };

  const cols: Column<ScheduleRow>[] = [
    { id: "n", header: "EMI #", accessor: (r) => r.n },
    { id: "due", header: "Due date", accessor: (r) => r.due, cell: (r) => dshow(r.due) },
    { id: "p", header: "Principal", align: "right", accessor: (r) => r.principal - r.paidP, cell: (r) => inr(r.principal - r.paidP) },
    { id: "i", header: "Interest", align: "right", accessor: (r) => r.interest - r.paidI, cell: (r) => inr(r.interest - r.paidI) },
    { id: "t", header: "Total", align: "right", accessor: (r) => instOwed(r), cell: (r) => <b>{inr(instOwed(r))}</b> },
    { id: "s", header: "Status", accessor: (r) => (r.due < today ? "Overdue" : "Pending"), cell: (r) => <Badge tone={r.due < today ? "danger" : "warning"} dot>{r.due < today ? "Overdue" : "Pending"}</Badge> },
  ];

  const total = num(v.amount) + num(v.penalty);
  return (
    <>
      <PageHeader title="Record payment" description={`${loan.no} · ${memberName(db, loan.memberId)}`} backHref={`/loans/${loan.id}`} />
      <Grid cols={3} className="mb-5">
        <StatCard label="Outstanding principal" tone="primary" value={inr2(s.out)} />
        <StatCard label="Unpaid interest" tone="warning" value={inr2(s.outInt)} />
        <StatCard label="Overdue now" tone={s.overdue ? "danger" : "default"} value={inr2(s.overdue)} sub={`${s.odDays} days`} />
      </Grid>

      <div className="mb-5">
        <h2 className="mb-2 text-[15px] font-semibold">Loan dues</h2>
        <DataTable name="loan-dues" columns={cols} rows={unpaid} searchable={false} pageSize={10} getRowId={(r) => String(r.n)} />
      </div>

      <form onSubmit={submit} noValidate>
        <Card>
          <CardHeader title="Payment" description="Interest is collected first, then principal, starting from the earliest unpaid EMI." />
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Payment date" required><Input type="date" value={v.date} min={loan.disbDate > backDateFloor(db) ? loan.disbDate : backDateFloor(db)} max={today} onChange={(e) => set({ date: e.target.value })} /></Field>
              <Field label="Payment type"><Select value={v.type} onValueChange={(type) => set({ type })} options={TYPES} /></Field>
              <Field label="Principal + interest (₹)" required><Input type="number" inputMode="decimal" min={0} step="0.01" value={v.amount} onChange={(e) => set({ amount: e.target.value })} className="tabular" /></Field>
              <Field label="Penalty paid (₹)"><Input type="number" inputMode="decimal" min={0} step="0.01" value={v.penalty} onChange={(e) => set({ penalty: e.target.value })} className="tabular" /></Field>
              <Field label="Total paid (₹)"><Input value={total.toFixed(2)} disabled readOnly className="tabular font-semibold" /></Field>
              <Field label="Payment mode"><Select value={v.mode} onValueChange={(mode) => set({ mode, accountId: "" })} options={[{ value: "Cash", label: "Cash" }, { value: "Bank", label: "Bank" }]} /></Field>
              <Field label="Cash / bank account" required className="sm:col-span-2"><Select value={v.accountId} onValueChange={(accountId) => set({ accountId })} placeholder="Select account" options={accountOptions(db, accountKindsFor(v.mode))} /></Field>
            </div>
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="actions-row flex flex-wrap gap-2">
              <Button type="submit" loading={busy}>Save payment</Button>
              <Button variant="outline" onClick={() => set({ amount: String(s.out + s.outInt) })}>Pay all dues</Button>
              <Button variant="outline" disabled={!s.overdue} onClick={() => set({ amount: String(s.overdue) })}>Pay overdue</Button>
              <Button asChild variant="ghost"><Link href={`/loans/${loan.id}`}>Cancel</Link></Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </>
  );
}
