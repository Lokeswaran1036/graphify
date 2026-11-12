"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Alert } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { memberOf } from "@/lib/engine";
import { useDB } from "@/lib/store";
import { dshow, inr, num } from "@/lib/utils";
import { printReceipt } from "../lib/docs";
import {
  activeBatchOf, applyPay, defaultAccount, dues, emiAlloc, emiNeed, lastTxDate, loanById, outP, PAY_LABEL, planPayment, type PayForm,
} from "../lib/engine";
import type { GoldPayType } from "../lib/types";
import { useGoldDB } from "../lib/use-gold";
import { AccountPick, GoldLoading, NotFound, Panel, PRow } from "./shared";

export function LoanPayPage() {
  const db = useGoldDB();
  const { id } = useParams<{ id: string }>();
  if (!db) return <GoldLoading />;
  const l = loanById(db, id);
  if (!l) return <NotFound what="Gold loan" href="/gold/loans" label="Back to loan book" />;
  if (l.status !== "Active") return <NotFound what={`Active loan (${l.no} is ${l.status})`} href={`/gold/loans/${l.id}`} label="Back to loan" />;
  return <PayForm_ loanId={l.id} />;
}

function PayForm_({ loanId }: { loanId: string }) {
  const db = useGoldDB()!;
  const l = loanById(db, loanId)!;
  const router = useRouter();
  const confirm = useConfirm();
  const full = useSearchParams().get("t") === "full";
  const emi = !!l.emi;
  const types: GoldPayType[] = emi ? ["EMI", "FullRedemption"] : ["InterestOnly", "PartPayment", "FullRedemption"];
  const [type, setType] = React.useState<GoldPayType>(full ? "FullRedemption" : types[0]);
  const [date, setDate] = React.useState(db.businessDate);
  const [mode, setMode] = React.useState("Cash");
  const [accountId, setAccountId] = React.useState(defaultAccount(db, "Cash", l.branchId));
  const [ref, setRef] = React.useState("");
  const [remarks, setRemarks] = React.useState("");
  const [vals, setVals] = React.useState({ p: "0", i: "0", pen: "0", fcl: "0", ea: "" });
  const [err, setErr] = React.useState("");
  const m = memberOf(db, l.memberId);
  const last = lastTxDate(db, l);
  const d = dues(db, l, date || db.businessDate);

  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- the payment form is derived from the loan and date on purpose
  const fill = React.useCallback((t: GoldPayType, dt: string) => {
    const dd = dues(db, l, dt || db.businessDate);
    if (t === "InterestOnly") setVals({ p: "0", i: String(dd.I), pen: String(dd.pen), fcl: "0", ea: "" });
    else if (t === "PartPayment") setVals({ p: "", i: "0", pen: "0", fcl: "0", ea: "" });
    else if (t === "FullRedemption") setVals({ p: String(dd.P), i: String(dd.I), pen: String(dd.pen), fcl: String(dd.fcl), ea: "" });
    else {
      const need = emiNeed(l, dt || db.businessDate);
      const a = emiAlloc(l, need);
      setVals({ p: String(a.p), i: String(a.i), pen: String(dd.pen), fcl: "0", ea: need + dd.pen > 0 ? String(need) : "" });
    }
  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- see above
  }, [db, l]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- refill the amounts when the payment type or date changes
  React.useEffect(() => { fill(type, date); }, [type, date, fill]);

  const onEmi = (v: string) => {
    const a = emiAlloc(l, num(v));
    setVals((x) => ({ ...x, ea: v, p: String(a.p), i: String(a.i) }));
  };
  const form: PayForm = { date, type, mode, accountId, ref, principal: num(vals.p), interest: num(vals.i), penalty: num(vals.pen), fcl: type === "FullRedemption" ? num(vals.fcl) : 0, emiAmount: num(vals.ea), remarks };
  const total = form.principal + form.interest + form.penalty + form.fcl;
  const alloc = emi && type === "EMI" ? emiAlloc(l, num(vals.ea)) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    try {
      const plan = planPayment(db, l, form);
      const bt = activeBatchOf(db, l);
      if (plan.close && bt && !(await confirm({ title: "Gold is repledged", description: `The gold of ${l.no} is currently repledged with the bank (batch ${bt.no}). Closing the loan means the gold must be redeemed from the bank. Continue?`, confirmLabel: "Continue" }))) return;
      const pay = useDB.getState().update((x) => applyPay(x, loanById(x, l.id)!, planPayment(x, loanById(x, l.id)!, form)));
      toast.success(`Payment ${pay.no} recorded — ${inr(pay.total)}${plan.close ? " · loan closed" : ""}`);
      router.push(`/gold/loans/${l.id}`);
      printReceipt(useDB.getState().db!, pay);
    } catch (ex) {
      const msg = ex instanceof Error ? ex.message : "Could not record the payment";
      setErr(msg);
      toast.error(msg);
    }
  };
  const num_ = (k: "p" | "i" | "pen" | "fcl") => (e: React.ChangeEvent<HTMLInputElement>) => setVals({ ...vals, [k]: e.target.value });

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={`Collect payment — ${l.no}`} backHref={`/gold/loans/${l.id}`} description={`${m?.name ?? ""} · Loan ${inr(l.amount)} · Outstanding ${inr(outP(l))}`} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader eyebrow="Receipt" index="01" title="Payment details" />
          <CardContent className="space-y-4">
            {err && <Alert tone="danger">{err}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Payment date" required hint={`Not earlier than ${dshow(last)}`}><Input type="date" min={last} max={db.businessDate} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label="Payment type" required><Select value={type} onValueChange={(v) => setType(v as GoldPayType)} options={types.map((t) => ({ value: t, label: PAY_LABEL[t] }))} /></Field>
              <AccountPick db={db} mode={mode} accountId={accountId} branchId={l.branchId} onChange={(mo, a) => { setMode(mo); setAccountId(a); }} />
              {mode !== "Cash" && <Field label="Transaction ref / UPI ID"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / cheque no / UPI ref" /></Field>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {type === "EMI" && <Field label="EMI amount received (₹)" hint={alloc?.al.length ? `Applied to EMI #${alloc.al.map((x) => x.n).join(", #")}` : undefined} error={alloc && alloc.left > 0 ? `₹${alloc.left} exceeds the remaining EMI balance` : undefined}><Input type="number" min="1" step="1" value={vals.ea} onChange={(e) => onEmi(e.target.value)} /></Field>}
              <Field label="Principal paid (₹)"><Input type="number" min="0" step="1" value={vals.p} readOnly={type === "EMI"} onChange={num_("p")} /></Field>
              <Field label="Interest paid (₹)"><Input type="number" min="0" step="1" value={vals.i} readOnly={type === "EMI"} onChange={num_("i")} /></Field>
              <Field label="Penalty paid (₹)"><Input type="number" min="0" step="1" value={vals.pen} onChange={num_("pen")} /></Field>
              {type === "FullRedemption" && d.fcl > 0 && <Field label="Pre-closure charge (₹)"><Input type="number" min="0" step="1" value={vals.fcl} onChange={num_("fcl")} /></Field>}
            </div>
            <Field label="Remarks"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional notes" /></Field>
            <div className="actions-row flex flex-wrap gap-2">
              <Button type="submit" variant="success">Record and print receipt</Button>
              <Button asChild variant="outline"><Link href={`/gold/loans/${l.id}`}>Cancel</Link></Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader eyebrow="Dues" title={`As of ${dshow(date)}`} />
          <CardContent className="space-y-3">
            <Panel>
              <PRow label="Principal outstanding" tone="info">{inr(d.P)}</PRow>
              <PRow label={emi ? "Interest (EMI due)" : `Interest (${d.age} days)`} tone="warning">{inr(d.I)}</PRow>
              <PRow label="Penalty due" tone="danger">{inr(d.pen)}</PRow>
              {d.fcl > 0 && <PRow label="Pre-closure charge (if closed)">{inr(d.fcl)}</PRow>}
              <PRow label="Total due" strong>{inr(d.total)}</PRow>
            </Panel>
            <Panel><PRow label="Total collection" strong>{inr(total)}</PRow></Panel>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
