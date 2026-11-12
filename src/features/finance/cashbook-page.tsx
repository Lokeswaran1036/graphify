"use client";

import { Can } from "@/components/ui/can";
import * as React from "react";
import Link from "next/link";
import { Download, Plus, Printer } from "lucide-react";
import { useData } from "@/lib/store";
import { cn, csvCell, dshow, download, inr, inr2 } from "@/lib/utils";
import { printDocument, escapeHtml } from "@/lib/print";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/feedback";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { cashBook, type CashLine } from "./lib";

export function CashBookPage() {
  const db = useData();
  const [range, setRange] = React.useState<{ from?: string; to?: string }>({});
  const [branch, setBranch] = React.useState("");
  const from = range.from ?? db.businessDate;
  const to = range.to ?? db.businessDate;
  const cb = React.useMemo(() => cashBook(db, from, to, branch), [db, from, to, branch]);

  const setFrom = (v: string) => v && setRange({ from: v, to: to < v ? v : to });
  const setTo = (v: string) => v && setRange({ from: from > v ? v : from, to: v });

  const rows = Math.max(cb.left.length, cb.right.length);
  const title = `Cash Book ${dshow(from)} – ${dshow(to)}`;
  const pad = (a: CashLine[]) => Array.from({ length: rows }, (_, i) => a[i]);

  const exportExcel = () => {
    const m = [["Section", "Particulars", "Amount"], ...cb.left.map((r) => ["Received", r[0], r[1]]), ...cb.right.map((r) => ["Paid", r[0], r[1]])];
    download("cashbook.csv", m.map((r) => r.map(csvCell).join(",")).join("\n"));
  };
  const print = () => {
    const body = pad(cb.left)
      .map((l, i) => {
        const r = pad(cb.right)[i];
        return `<tr><td>${l ? escapeHtml(l[0]) : ""}</td><td class="r">${l ? inr2(l[1]) : ""}</td><td>${r ? escapeHtml(r[0]) : ""}</td><td class="r">${r ? inr2(r[1]) : ""}</td></tr>`;
      })
      .join("");
    printDocument(db, title, `<table><tr><th>Received (Dr)</th><th class="r">Amount</th><th>Payment (Cr)</th><th class="r">Amount</th></tr>${body}<tr><th>Total</th><th class="r">${inr2(cb.totalDr)}</th><th>Total</th><th class="r">${inr2(cb.totalCr)}</th></tr></table>`);
  };

  const cash = cb.position.filter((r) => r.account.kind !== "Bank");
  const bank = cb.position.filter((r) => r.account.kind === "Bank");
  const sum = (arr: typeof cb.position, k: "closing") => arr.reduce((a, r) => a + r[k], 0);
  const positionRow = (r: (typeof cb.position)[number]) => (
    <tr key={r.account.id} className="border-b border-border/70">
      <td className="px-4 py-2.5">
        <div className="font-medium">{r.account.name}</div>
        {r.account.accNo && <div className="text-xs text-muted-foreground">A/c {r.account.accNo}</div>}
      </td>
      <td className="px-4 py-2.5"><Badge tone={r.account.kind === "Bank" ? "info" : "warning"}>{r.account.kind}</Badge></td>
      <td className="px-4 py-2.5 text-right">{inr2(r.opening)}</td>
      <td className="px-4 py-2.5 text-right text-success">+{inr2(r.in)}</td>
      <td className="px-4 py-2.5 text-right text-danger">-{inr2(r.out)}</td>
      <td className="px-4 py-2.5 text-right font-semibold">{inr2(r.closing)}</td>
    </tr>
  );
  const totalRow = (label: string, value: number, tone = "bg-muted/60") => (
    <tr className={tone}>
      <td colSpan={5} className="px-4 py-2.5 text-right font-semibold">{label}</td>
      <td className="px-4 py-2.5 text-right font-semibold">{inr2(value)}</td>
    </tr>
  );

  return (
    <>
      <PageHeader
        title="Cash Book"
        description="Daily receipts and payments for the selected period, balanced to the closing cash and bank position."
        actions={
          <>
            <Button variant="outline" onClick={exportExcel}><Download /> Excel</Button>
            <Button variant="outline" onClick={print}><Printer /> Print</Button>
            <Can perm="finance.post"><Button asChild variant="success"><Link href="/voucher/receipt"><Plus /> Receipt voucher</Link></Button></Can>
            <Can perm="finance.post"><Button asChild variant="outline"><Link href="/voucher/payment"><Plus /> Payment voucher</Link></Button></Can>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-3">
          <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Branch">
            <Select value={branch} onValueChange={setBranch} placeholder="All branches" options={db.branches.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))} />
          </Field>
        </CardContent>
      </Card>

      <Grid cols={4} className="mb-4">
        <StatCard label="Opening balance" value={inr(cb.opening)} />
        <StatCard label="Total received (DR)" tone="success" value={inr(cb.tin)} />
        <StatCard label="Total paid out (CR)" tone="danger" value={inr(cb.tout)} />
        <StatCard label="Closing balance" value={inr(cb.closing)} sub={cb.closing >= cb.opening ? "Surplus" : "Deficit"} />
      </Grid>

      <Card className="mb-4">
        <CardHeader title={`Cash Book — ${dshow(from)}${to !== from ? ` to ${dshow(to)}` : ""}`} actions={<span className="text-[13px] text-muted-foreground">{cb.txCount} transactions</span>} />
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="tabular w-full min-w-[640px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="bg-muted/60 text-xs font-semibold">
                  <th scope="col" className="w-[36%] px-4 py-2.5 text-left text-primary">RECEIVED (DR)</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-muted-foreground">AMOUNT (₹)</th>
                  <th scope="col" className="w-[36%] px-4 py-2.5 text-left text-danger">PAYMENT (CR)</th>
                  <th scope="col" className="px-4 py-2.5 text-right text-muted-foreground">AMOUNT (₹)</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: rows }, (_, i) => {
                  const l = cb.left[i];
                  const r = cb.right[i];
                  const strong = (x?: CashLine) => x && (x[0] === "Opening Balance" || x[0] === "Closing Balance");
                  return (
                    <tr key={i}>
                      <td className={cn("border-t border-border/70 px-4 py-2", strong(l) && "font-semibold")}>{l?.[0]}</td>
                      <td className={cn("border-t border-border/70 px-4 py-2 text-right", strong(l) && "font-semibold")}>{l && inr2(l[1])}</td>
                      <td className={cn("border-t border-l border-border/70 px-4 py-2", strong(r) && "font-semibold")}>{r?.[0]}</td>
                      <td className={cn("border-t border-border/70 px-4 py-2 text-right", strong(r) && "font-semibold")}>{r && inr2(r[1])}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-muted/60 font-semibold">
                  <td className="border-t border-border px-4 py-2.5">Total</td>
                  <td className="border-t border-border px-4 py-2.5 text-right" data-testid="total-dr">{inr2(cb.totalDr)}</td>
                  <td className="border-t border-l border-border px-4 py-2.5">Total</td>
                  <td className="border-t border-border px-4 py-2.5 text-right" data-testid="total-cr">{inr2(cb.totalCr)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader title={`Cash & Bank Position — as at ${dshow(to)}`} />
        <CardContent>
          {cb.position.length === 0 ? (
            <EmptyState title="No active accounts" description="There are no active cash or bank accounts for this branch." action={<Button asChild variant="outline"><Link href="/accounts">Manage accounts</Link></Button>} />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="tabular w-full min-w-[640px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="bg-muted/60 text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 text-left">Account</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Type</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Opening</th>
                    <th scope="col" className="px-4 py-2.5 text-right">In</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Out</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Closing</th>
                  </tr>
                </thead>
                <tbody>
                  {cash.map(positionRow)}
                  {totalRow("Total Cash in Hand", sum(cash, "closing"))}
                  {bank.map(positionRow)}
                  {totalRow("Total Bank Balance", sum(bank, "closing"))}
                  {totalRow("= Total Cash + Bank Position", sum(cb.position, "closing"), "bg-success-soft")}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Grid cols={2}>
        <Card>
          <CardHeader title="Received Breakdown" />
          <CardContent>
            {cb.receivedGroups.length ? cb.receivedGroups.map(([k, v]) => <KV key={k} label={k}>{inr2(v)}</KV>) : <EmptyState title="Nothing received" description="No receipts in this period." />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Paid Out Breakdown" />
          <CardContent>
            {cb.paidGroups.length ? cb.paidGroups.map(([k, v]) => <KV key={k} label={k}>{inr2(v)}</KV>) : <KV label="Total Paid Out">₹0</KV>}
          </CardContent>
        </Card>
      </Grid>
    </>
  );
}
