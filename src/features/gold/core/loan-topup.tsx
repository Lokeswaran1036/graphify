"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { memberOf } from "@/lib/engine";
import { useDB } from "@/lib/store";
import { addDays, money, inr, inr2, num } from "@/lib/utils";
import { defaultAccount, itemsWeight, lastTxDate, loanById, maxTopup, outP, purRate, schemeOf, topupLoan } from "../lib/engine";
import { useGoldDB } from "../lib/use-gold";
import { AccountPick, GoldLoading, NotFound, Panel, PRow } from "./shared";

export function LoanTopupPage() {
  const db = useGoldDB();
  const { id } = useParams<{ id: string }>();
  if (!db) return <GoldLoading />;
  const l = loanById(db, id);
  if (!l) return <NotFound what="Gold loan" href="/gold/loans" label="Back to loan book" />;
  if (l.status !== "Active") return <NotFound what={`Active loan (${l.no} is ${l.status})`} href={`/gold/loans/${l.id}`} label="Back to loan" />;
  if (l.emi) return <NotFound what="Top-up for an EMI loan" href={`/gold/loans/${l.id}`} label="Back to loan" />;
  return <TopupForm loanId={l.id} />;
}

function TopupForm({ loanId }: { loanId: string }) {
  const db = useGoldDB()!;
  const l = loanById(db, loanId)!;
  const router = useRouter();
  const today = db.businessDate;
  const t = maxTopup(db, l);
  const [amount, setAmount] = React.useState("0");
  const [date, setDate] = React.useState(today);
  const [due, setDue] = React.useState(l.due > today ? l.due : addDays(today, 30));
  const [mode, setMode] = React.useState("Cash");
  const [accountId, setAccountId] = React.useState(defaultAccount(db, "Cash", l.branchId));
  const [remarks, setRemarks] = React.useState("");
  const a = num(amount);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      useDB.getState().update((x) => topupLoan(x, loanById(x, l.id)!, { amount: a, date, due, accountId, remarks }));
      toast.success(`Top-up of ${inr(money(a))} approved for ${l.no}`);
      router.push(`/gold/loans/${l.id}`);
    } catch (ex) {
      toast.error(ex instanceof Error ? ex.message : "Could not approve the top-up");
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={`Top-up — ${l.no}`} backHref={`/gold/loans/${l.id}`} description={`${memberOf(db, l.memberId)?.name ?? ""} · ${itemsWeight(l.items).toFixed(3)} g · ${schemeOf(db, l)?.name ?? ""}`} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader eyebrow="Request" title="Top-up request" />
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Top-up amount (₹)" required><Input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
              <Field label="Loan date" required><Input type="date" min={lastTxDate(db, l)} max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label="Due date" required><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
              <div className="hidden sm:block" />
              <AccountPick db={db} mode={mode} accountId={accountId} branchId={l.branchId} amount={a} onChange={(m, ac) => { setMode(m); setAccountId(ac); }} />
            </div>
            <Field label="Remarks"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Top-up reason / notes" /></Field>
            <div className="flex gap-2"><Button type="submit">Approve top-up</Button><Button asChild variant="outline"><Link href={`/gold/loans/${l.id}`}>Back to loan</Link></Button></div>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Valuation" title="Gold revaluation" />
            <CardContent>
              <Panel>
                <PRow label="Total weight">{itemsWeight(l.items).toFixed(3)} g</PRow>
                <PRow label="Today's 22ct rate">{inr2(purRate(db, "22"))}/g</PRow>
                <PRow label="Revalued gold">{inr(t.val)}</PRow>
                <PRow label={`LTV (${t.ltv.toFixed(2)}%)`}>{inr((t.val * t.ltv) / 100)}</PRow>
                <PRow label="Less: outstanding">− {inr(t.d0.P)}</PRow>
                <PRow label="Less: interest due">− {inr(t.d0.I)}</PRow>
                <PRow label="Max top-up available" tone="success" strong>{inr(t.max)}</PRow>
              </Panel>
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Preview" title="After top-up" />
            <CardContent>
              <Panel>
                <PRow label="Top-up amount">{a ? inr(a) : "₹ —"}</PRow>
                <PRow label="Monthly interest (new total)">{a ? inr(money(((t.d0.P + a) * num(l.rate)) / 1200)) : "₹ —"}</PRow>
                <PRow label="Total new exposure" strong>{a ? inr(outP(l) + a) : "₹ —"}</PRow>
              </Panel>
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}
