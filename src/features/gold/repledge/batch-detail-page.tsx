"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import type { DB } from "@/lib/types";
import { branchName, memberOf } from "@/lib/engine";
import { EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV, SectionLabel } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { useConfirm } from "@/components/ui/confirm";
import { run } from "@/lib/actions";
import { printDocument, escapeHtml as esc } from "@/lib/print";
import { useDB } from "@/lib/store";
import { daysBetween, dshow, inr, inr2, num } from "@/lib/utils";
import { gold, itemsWeight, loanById, outP } from "../lib/engine";
import type { GoldBatch, GoldLoan } from "../lib/types";
import { GoldStatusBadge, LoanLink, fx, sumK, withGold } from "../registers/bits";
import { activateBatch, batchAccrued, cancelBatch, closeBatch } from "./lib";

const bankAccounts = (db: DB, kinds: string[]) => db.accounts.filter((a) => a.active && kinds.includes(a.kind)).map((a) => ({ value: a.id, label: a.name }));

function ActivateForm({ db, b }: { db: DB; b: GoldBatch }) {
  const [amount, setAmount] = React.useState(String(Math.max(0, b.amount - b.pfAmt - b.appr)));
  const [date, setDate] = React.useState(db.businessDate);
  const [accountId, setAccountId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const confirm = useConfirm();
  const activate = () => run(() => useDB.getState().update((d) => activateBatch(d, b.id, { amount: num(amount), date, accountId })), `Batch activated. ${inr(num(amount))} disbursed by bank.`);
  const cancel = async () => {
    if (!reason.trim()) return void toast.error("Enter a cancellation reason");
    if (await confirm({ title: `Cancel batch ${b.no}?`, tone: "danger", confirmLabel: "Cancel batch", description: "The loans become available for repledge again." })) {
      run(() => useDB.getState().update((d) => cancelBatch(d, b.id, reason)), "Batch cancelled");
    }
  };
  return (
    <CardContent className="space-y-3">
      <SectionLabel>Activate — bank disbursed the funds</SectionLabel>
      <Field label="Disbursed amount (₹)" hint="Net amount actually received from the bank" required><Input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Date" required><Input type="date" value={date} min={b.date} max={db.businessDate} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Cash / bank account" required><Select value={accountId} onValueChange={setAccountId} placeholder="Select account" options={bankAccounts(db, ["Bank"])} /></Field>
      <Button onClick={activate}>Activate batch</Button>
      <SectionLabel className="border-t border-border pt-4">Cancel</SectionLabel>
      <Field label="Cancellation reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this batch cancelled?" /></Field>
      <Button variant="outline" className="text-danger" onClick={cancel}>Cancel batch</Button>
    </CardContent>
  );
}

function CloseForm({ db, b, est }: { db: DB; b: GoldBatch; est: number }) {
  const [amount, setAmount] = React.useState(String(est));
  const [date, setDate] = React.useState(db.businessDate);
  const [accountId, setAccountId] = React.useState(b.accountId ?? "");
  const accrued = batchAccrued(b, db.businessDate);
  const close = () => run(() => useDB.getState().update((d) => closeBatch(d, b.id, { amount: num(amount), date, accountId })), `Batch ${b.no} closed — ${inr(num(amount))} repaid to bank`);
  return (
    <CardContent className="space-y-3">
      <SectionLabel>Close — repay the bank</SectionLabel>
      <div className="rounded-xl bg-primary-soft px-4 py-2">
        <KV label="Principal">{inr(b.disbursed)}</KV>
        <KV label="Accrued bank interest"><span className="text-danger">{inr(accrued)}</span></KV>
        <KV className="mt-1 border-t border-border/60 pt-2 text-base" label="Estimated total">{inr(est)}</KV>
      </div>
      <Field label="Actual closure amount (₹)" required><Input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Date" required><Input type="date" value={date} min={b.activatedOn} max={db.businessDate} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Cash / bank account" required><Select value={accountId} onValueChange={setAccountId} placeholder="Select account" options={bankAccounts(db, ["Bank", "Cash"])} /></Field>
      <Button onClick={close}>Close batch — repay bank</Button>
    </CardContent>
  );
}

function printBatch(db: DB, b: GoldBatch, loans: GoldLoan[]) {
  printDocument(
    db, `Repledge Batch ${b.no}`,
    `<table><tr><th>Bank</th><td>${esc(b.bankName)} ${esc(b.bankBranch)}</td><th>Status</th><td>${b.status}</td></tr><tr><th>Account</th><td>${esc(b.accNo)} (${esc(b.holder)})</td><th>Packet</th><td>${esc(b.packet)}</td></tr><tr><th>Repledge date</th><td>${dshow(b.date)}</td><th>Due</th><td>${dshow(b.due)}</td></tr><tr><th>Amount</th><td>${inr2(b.amount)}</td><th>Disbursed</th><td>${inr2(b.disbursed)}</td></tr></table><h3>Loans</h3><table><tr><th>Loan</th><th>Member</th><th>Outstanding</th><th>Gold g</th></tr>${loans.map((l) => `<tr><td>${l.no}</td><td>${esc(memberOf(db, l.memberId)?.name)}</td><td>${inr2(outP(l))}</td><td>${fx(itemsWeight(l.items))}</td></tr>`).join("")}</table>`,
  );
}

function BatchDetail({ db }: { db: DB }) {
  const { id } = useParams<{ id: string }>();
  const b = gold(db).batches.find((x) => x.id === id);
  if (!b) return <EmptyState title="Batch not found" action={<Button asChild variant="outline"><Link href="/gold/batches">Back to batches</Link></Button>} />;

  const loans = b.loanIds.map((x) => loanById(db, x)).filter((l): l is GoldLoan => !!l);
  const accrued = batchAccrued(b, db.businessDate);
  const est = b.disbursed + accrued;
  const goldG = sumK(loans, (l) => itemsWeight(l.items));
  const days = Math.max(0, daysBetween(b.activatedOn, db.businessDate));

  return (
    <>
      <PageHeader
        backHref="/gold/batches" title={b.no} meta={<GoldStatusBadge status={b.status} />}
        description={`${b.bankName}${b.bankBranch ? ` · ${b.bankBranch}` : ""} · ${branchName(db, loans[0]?.branchId ?? "")}`}
        actions={<Button variant="outline" onClick={() => printBatch(db, b, loans)}><Printer /> Print</Button>}
      />
      <Grid cols={4} className="mb-4">
        <StatCard label="Disbursed amount" tone="primary" value={inr(b.disbursed)} />
        <StatCard label="Total gold" value={`${fx(goldG)}g`} />
        <StatCard label="Accrued bank interest" tone="danger" value={inr(accrued)} sub={b.status === "Active" ? `${days} days × ${num(b.rate).toFixed(2)}%` : `0 days × ${num(b.rate).toFixed(2)}%`} />
        <StatCard label="Estimated closure amount" value={inr(b.status === "Closed" ? (b.closure?.amount ?? 0) : b.status === "Active" ? est : 0)} />
      </Grid>
      <div className="mb-4 grid items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Batch details" />
          <CardContent className="grid gap-x-8 sm:grid-cols-2">
            <KV label="Bank name">{b.bankName}</KV>
            <KV label="Bank branch">{b.bankBranch || "—"}</KV>
            <KV label="Account no">{b.accNo || "—"}</KV>
            <KV label="Account holder">{b.holder || "—"}</KV>
            <KV label="Interest rate">{num(b.rate).toFixed(2)}% p.m.</KV>
            <KV label="Gold packet no">{b.packet || "—"}</KV>
            <KV label="Repledge date">{dshow(b.date)}</KV>
            <KV label="Due date">{dshow(b.due)}</KV>
            <KV label="Repledge amount">{inr(b.amount)}</KV>
            <KV label="Fees (proc + appraiser)">{inr(b.pfAmt + b.appr)}</KV>
            <KV label="Activated on">{b.activatedOn ? dshow(b.activatedOn) : "Pending"}</KV>
            <KV label="Closed on">{b.closedOn ? dshow(b.closedOn) : "—"}</KV>
            {b.remarks && <KV label="Remarks">{b.remarks}</KV>}
            {b.cancelReason && <KV label="Cancel reason">{b.cancelReason}</KV>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Actions" />
          {b.status === "Initiated" ? <ActivateForm db={db} b={b} /> : b.status === "Active" ? <CloseForm db={db} b={b} est={est} /> : (
            <CardContent className="text-sm text-muted-foreground">
              This batch is {b.status.toLowerCase()}.
              {b.status === "Closed" && b.closure && ` Repaid ${inr(b.closure.amount)} (principal ${inr(b.closure.principal)} + interest ${inr(b.closure.interest)}) on ${dshow(b.closedOn)}.`}
            </CardContent>
          )}
        </Card>
      </div>
      <Card>
        <CardHeader title={`Loans in batch (${loans.length})`} description={`Total gold ${fx(goldG)}g · Outstanding ${inr(sumK(loans, outP))}`} />
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="tabular w-full min-w-[560px] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 text-left font-semibold">#</th><th className="px-3 py-2.5 text-left font-semibold">Loan</th><th className="px-3 py-2.5 text-left font-semibold">Member</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Outstanding</th><th className="px-3 py-2.5 text-right font-semibold">Gold (g)</th><th className="px-3 py-2.5 text-left font-semibold">Status</th><th />
                </tr>
              </thead>
              <tbody>
                {loans.map((l, i) => (
                  <tr key={l.id}>
                    <td className="border-t border-border px-3 py-2">{i + 1}</td>
                    <td className="border-t border-border px-3 py-2"><LoanLink loan={l} /></td>
                    <td className="border-t border-border px-3 py-2">{memberOf(db, l.memberId)?.name}<div className="text-xs text-muted-foreground">{memberOf(db, l.memberId)?.mobile}</div></td>
                    <td className="border-t border-border px-3 py-2 text-right font-semibold">{inr(outP(l))}</td>
                    <td className="border-t border-border px-3 py-2 text-right">{fx(itemsWeight(l.items))}</td>
                    <td className="border-t border-border px-3 py-2"><span className="inline-flex gap-1.5"><GoldStatusBadge status={l.status} />{l.batchId === b.id && <Badge tone="primary">Repledged</Badge>}</span></td>
                    <td className="border-t border-border px-3 py-2 text-right">{l.status === "Active" && <Button asChild variant="success" size="sm"><Link href={`/gold/loans/${l.id}/pay`}>Pay</Link></Button>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted/60 font-semibold">
                <tr><td className="px-3 py-2.5" colSpan={3}>Total</td><td className="px-3 py-2.5 text-right">{inr(sumK(loans, outP))}</td><td className="px-3 py-2.5 text-right">{fx(goldG)}</td><td colSpan={2} /></tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

export default withGold(BatchDetail);
