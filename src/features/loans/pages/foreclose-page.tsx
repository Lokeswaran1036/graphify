"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileX } from "lucide-react";
import type { Payment } from "@/lib/types";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { memberName } from "@/lib/engine";
import { defaultForeclosureCharge, foreclose, foreclosureQuote } from "@/lib/domain/loan-ops";
import { anyLoan, type LoanRequest } from "@/lib/domain/loan-requests";
import { inr2, num } from "@/lib/utils";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { ReceiptDialog } from "../components/receipt-dialog";
import { accountOptions } from "../lib/options";

export function ForeclosePage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const router = useRouter();
  const [receipt, setReceipt] = React.useState<Payment | null>(null);
  const loan = db.loans.find((l) => l.id === id);
  if (!loan || (loan.status !== "Active" && !receipt)) {
    const any = anyLoan(db, id);
    return (
      <>
        <PageHeader title="Foreclose loan" backHref={any ? `/loans/${id}` : "/foreclosure"} />
        <Card>
          <EmptyState
            icon={FileX}
            title={any ? "This loan is not active" : "Loan not found"}
            description={any ? `Only an active loan can be foreclosed (this loan is ${any.status.toLowerCase()}).` : "This loan does not exist."}
            action={<Button asChild variant="outline"><Link href={any ? `/loans/${id}` : "/foreclosure"}>{any ? "Back to the loan" : "Back to foreclosure"}</Link></Button>}
          />
        </Card>
      </>
    );
  }
  return (
    <>
      <ForecloseForm loanId={loan.id} onDone={setReceipt} />
      <ReceiptDialog payment={receipt} loanNo={loan.no} title="Loan foreclosed and closed" onClose={() => router.push(`/loans/${loan.id}`)} />
    </>
  );
}

function ForecloseForm({ loanId, onDone }: { loanId: string; onDone: (p: Payment) => void }) {
  const db = useData();
  const confirm = useConfirm();
  const loan = db.loans.find((l) => l.id === loanId) as LoanRequest;
  const terms = defaultForeclosureCharge(db, loan);
  const [pct, setPct] = React.useState(String(terms.pct));
  const [accountId, setAccountId] = React.useState(db.accounts.find((a) => a.active && a.kind === "Cash")?.id ?? "");
  const [errors, setErrors] = React.useState<{ pct?: string; account?: string }>({});
  const quote = foreclosureQuote(db, loan, num(pct));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(pct);
    const next: typeof errors = {};
    if (pct.trim() === "" || !isFinite(n) || n < 0 || n > 100) next.pct = "Foreclosure charge must be between 0 and 100%";
    if (!accountId) next.account = "Select an account";
    setErrors(next);
    if (next.pct || next.account) return;
    const ok = await confirm({
      title: "Foreclose loan", description: `Collect ${inr2(quote.total)} and close ${loan.no}? Future interest will be waived.`, confirmLabel: "Foreclose", tone: "danger",
    });
    if (!ok) return;
    const pay = run(() => useDB.getState().update((d) => ({ ...foreclose(d, loanId, pct, accountId) })));
    if (pay) {
      toast.success("Loan foreclosed and closed");
      onDone(pay);
    }
  };

  return (
    <>
      <PageHeader title={`Foreclose ${loan.no}`} description={`${memberName(db, loan.memberId)} · closes the loan early and waives future interest`} backHref={`/loans/${loan.id}`} />
      <form onSubmit={submit} noValidate className="grid max-w-4xl gap-5 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader title="Foreclosure terms" />
          <CardContent className="space-y-4">
            <Alert tone="info">
              Pre-closure terms: {loan.preclosePct || 0}% · lock-in {loan.lockIn || 0} days · loan age {terms.age} days{terms.applies ? "" : " (charge waived)"}.
            </Alert>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Foreclosure charge (% of principal)" error={errors.pct} required>
                <Input type="number" inputMode="decimal" min={0} max={100} step="0.1" value={pct} onChange={(e) => { setPct(e.target.value); setErrors({}); }} className="tabular" aria-invalid={!!errors.pct} />
              </Field>
              <Field label="Account" required error={errors.account}>
                <Select value={accountId} onValueChange={(v) => { setAccountId(v); setErrors({}); }} placeholder="Select account" options={accountOptions(db)} aria-invalid={!!errors.account} />
              </Field>
            </div>
            <div className="actions-row flex flex-wrap gap-2">
              <Button type="submit" variant="destructive">Collect and close loan</Button>
              <Button asChild variant="ghost"><Link href={`/loans/${loan.id}`}>Cancel</Link></Button>
            </div>
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader title="Amount to collect" />
          <CardContent>
            <KV label="Outstanding principal">{inr2(quote.out)}</KV>
            <KV label="Interest accrued on due EMIs">{inr2(quote.intDue)}</KV>
            <KV label="Foreclosure charge">{inr2(quote.charge)}</KV>
            <KV label="Future interest"><span className="text-success">Waived</span></KV>
            <KV label="Total to collect" className="mt-1 border-t border-border pt-2.5 font-semibold"><span className="text-lg">{inr2(quote.total)}</span></KV>
          </CardContent>
        </Card>
      </form>
    </>
  );
}
