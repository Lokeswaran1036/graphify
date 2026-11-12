"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Banknote, CalendarClock, History, Landmark, Percent, Receipt, Send } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { addPeriod, loanStats, memberName } from "@/lib/engine";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { inr, inr2 } from "@/lib/utils";
import { FormBar, NumField } from "../components/form-bits";
import { createTopup, suggestTopup, topupQuote, type TopupForm } from "../lib/topup";

const FREQUENCIES = ["Weekly", "Fortnightly", "Monthly"].map((v) => ({ value: v, label: v }));
const METHODS = [{ value: "Flat", label: "Flat rate" }, { value: "Reducing", label: "Reducing" }];

export function TopupPage() {
  const db = useData();
  const router = useRouter();
  const queryLoan = useSearchParams().get("l") ?? "";
  const active = db.loans.filter((l) => l.status === "Active");
  const empty: TopupForm = { loanId: "", amount: "", rate: "", tenure: "", freq: "Weekly", method: "Flat", pf: "0", ins: "0", doc: "0", disbDate: db.businessDate, firstEmi: "" };
  const [f, setF] = React.useState<TopupForm>(() => (active.some((l) => l.id === queryLoan) ? suggestTopup(db, queryLoan, empty) : empty));
  /** The first EMI date is one period after disbursement until the user types one in. */
  const [firstTouched, setFirstTouched] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const firstEmi = firstTouched ? f.firstEmi : f.disbDate ? addPeriod(f.disbDate, f.freq, 1) : "";
  const form = { ...f, firstEmi };
  const q = React.useMemo(() => topupQuote(db, { ...f, firstEmi }), [db, f, firstEmi]);
  const old = db.loans.find((l) => l.id === f.loanId);
  const hasEmi = q.emi > 0;

  const set = <K extends keyof TopupForm>(k: K, v: TopupForm[K], resetFirst = false) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));
    if (resetFirst) setFirstTouched(false);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = submitForm(() => useDB.getState().update((d) => createTopup(d, form)), setErrors);
    if (!r) return;
    toast.success(`Top-up request ${r.no} submitted for approval (settles ${old?.no}).`);
    router.push(`/loans/${r.id}`);
  };

  if (!active.length)
    return (
      <>
        <PageHeader title="Loan top-up" description="Close an existing loan out of a larger new one." />
        <Card><EmptyState icon={Landmark} title="No active loans to top up" description="A top-up needs an active loan. Disburse a loan first." action={<Button asChild variant="outline"><Link href="/loans/new">New loan</Link></Button>} /></Card>
      </>
    );

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        title="Loan top-up" backHref="/loans"
        description="Closes the borrower's existing loan (outstanding principal plus due interest) out of the new loan and pays the balance in cash."
        actions={<Button asChild variant="outline"><Link href="/loans/topup-history"><History /> Top-up history</Link></Button>}
      />
      <Alert tone="info" className="mb-4">The new loan is created as a Pending request and goes through Approvals and Bulk Disbursement like any other loan. The old loan is settled when the top-up is disbursed.</Alert>

      <div className="space-y-4">
        <Card>
          <CardHeader title="Existing loan" />
          <CardContent>
            <Field label="Existing active loan" required error={errors.loanId}>
              <Select
                aria-label="Existing active loan" aria-invalid={!!errors.loanId} value={f.loanId} placeholder="Select loan"
                onValueChange={(v) => { setF((s) => suggestTopup(db, v, s)); setErrors({}); }}
                options={active.map((l) => ({ value: l.id, label: `${l.no} — ${memberName(db, l.memberId)} — outstanding ${inr(loanStats(db, l).out)}` }))}
              />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="New loan terms" />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <NumField label="New loan amount (₹)" required value={f.amount} onChange={(v) => set("amount", v)} error={errors.amount} />
            <NumField label="Interest rate (% p.a.)" required value={f.rate} onChange={(v) => set("rate", v)} error={errors.rate} />
            <NumField label="Tenure (instalments)" required value={f.tenure} onChange={(v) => set("tenure", v)} error={errors.tenure} />
            <Field label="EMI frequency"><Select aria-label="EMI frequency" value={f.freq} onValueChange={(v) => set("freq", v as TopupForm["freq"], true)} options={FREQUENCIES} /></Field>
            <Field label="Calculation method"><Select aria-label="Calculation method" value={f.method} onValueChange={(v) => set("method", v as TopupForm["method"])} options={METHODS} /></Field>
            <NumField label="Processing fee (%)" value={f.pf} onChange={(v) => set("pf", v)} error={errors.pf} />
            <NumField label="Insurance (%)" value={f.ins} onChange={(v) => set("ins", v)} />
            <NumField label="Document charge (%)" value={f.doc} onChange={(v) => set("doc", v)} />
            <Field label="Disbursement date" error={errors.disbDate}>
              <Input type="date" aria-label="Disbursement date" aria-invalid={!!errors.disbDate} value={f.disbDate} onChange={(e) => set("disbDate", e.target.value, true)} />
            </Field>
            <Field label="First EMI date" error={errors.firstEmi}>
              <Input type="date" aria-label="First EMI date" aria-invalid={!!errors.firstEmi} value={firstEmi} onChange={(e) => { setFirstTouched(true); set("firstEmi", e.target.value); }} />
            </Field>
          </CardContent>
        </Card>

        <Grid cols={4}>
          <StatCard label="Settlement of old loan" icon={Receipt} value={old ? inr2(q.settle) : "—"} sub="Outstanding principal plus interest due" />
          <StatCard label="Top-up fees" icon={Percent} value={hasEmi ? inr2(q.pf + q.ins + q.doc) : "—"} sub="Processing, insurance and document" />
          <StatCard label="EMI (new loan)" icon={CalendarClock} value={hasEmi ? inr2(q.emi) : "—"} />
          <StatCard label="Cash to member" icon={Banknote} tone={hasEmi && q.cash > 0 ? "success" : "default"} value={hasEmi ? inr2(q.cash) : "—"} sub="New net amount less settlement" />
        </Grid>
      </div>

      <FormBar>
        <span className="flex-1" />
        <Button asChild variant="outline"><Link href="/loans">Cancel</Link></Button>
        <Button type="submit"><Send /> Submit top-up for approval</Button>
      </FormBar>
    </form>
  );
}
