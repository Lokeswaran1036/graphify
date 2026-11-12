"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import type { DB } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { TrendChart } from "@/components/ui/trend-chart";
import { printDocument } from "@/lib/print";
import { addDays, dshow, inr, MONTHS } from "@/lib/utils";
import { activeG, gold, itemsWeight, loanById, outP, totalLoanAmt, dues } from "../lib/engine";
import { fx, lakh, sumK, withGold } from "../registers/bits";
import { RangeBar, ReportShell, type Range } from "./report-ui";
import { cashIn, incomeData, loansIn, monthStart, paysIn, projBank, projMonthly } from "./lib";

type P = { db: DB };

export function ProfitLossReport({ db }: P) {
  const [r, setR] = React.useState<Range>({ from: monthStart(db), to: db.businessDate });
  const d = incomeData(db, r.from, r.to);
  const net = d.income - d.expense;
  const print = () => printDocument(db, `Gold P&L ${dshow(r.from)} – ${dshow(r.to)}`,
    `<table><tr><th>Interest Income</th><td>${inr(d.interest)}</td></tr><tr><th>Penalty Income</th><td>${inr(d.penalty)}</td></tr><tr><th>Processing Fee</th><td>${inr(d.pf)}</td></tr><tr><th>Pre-closure Charges</th><td>${inr(d.fcl)}</td></tr><tr><th>Total Income</th><td>${inr(d.income)}</td></tr><tr><th>Bank Interest</th><td>${inr(d.bankInt)}</td></tr><tr><th>Repledge Fees</th><td>${inr(d.bankFee)}</td></tr><tr><th>Auction Write-offs</th><td>${inr(d.loss)}</td></tr><tr><th>Net Profit</th><td>${inr(net)}</td></tr></table>`);
  return (
    <ReportShell title="Profit & Loss" actions={<Button variant="outline" onClick={print}><Printer /> Print</Button>} filters={<RangeBar value={r} onApply={setR} />}>
      <Grid cols={2} className="mb-4">
        <Card><CardHeader title="Income" actions={<b className="tabular text-success">{inr(d.income)}</b>} /><CardContent>
          <KV label="Interest income">{inr(d.interest)}</KV><KV label="Penalty income">{inr(d.penalty)}</KV><KV label="Processing fee income">{inr(d.pf)}</KV><KV label="Pre-closure charges">{inr(d.fcl)}</KV>
          <KV className="border-t border-border font-semibold" label="Total income">{inr(d.income)}</KV></CardContent></Card>
        <Card><CardHeader title="Expenses" actions={<b className="tabular text-danger">{inr(d.expense)}</b>} /><CardContent>
          <KV label="Bank interest (repledge)">{inr(d.bankInt)}</KV><KV label="Repledge fees">{inr(d.bankFee)}</KV><KV label="Auction write-offs">{inr(d.loss)}</KV>
          <KV className="border-t border-border font-semibold" label="Total expenses">{inr(d.expense)}</KV></CardContent></Card>
      </Grid>
      <Card className="p-6 text-center"><p className="eyebrow">Net {net >= 0 ? "profit" : "loss"}</p><p className={`tabular text-3xl font-semibold ${net >= 0 ? "text-success" : "text-danger"}`}>{inr(net)}</p></Card>
    </ReportShell>
  );
}

export function BalanceSheetReport({ db }: P) {
  const cashBank = cashIn(db, ["Cash", "Petty", "Bank"]);
  const recv = sumK(activeG(db), outP);
  const borrow = sumK(gold(db).batches.filter((b) => b.status === "Active"), "disbursed");
  const assets = cashBank + recv;
  return (
    <ReportShell title={`Balance Sheet — as at ${dshow(db.businessDate)}`}>
      <Grid cols={2} className="mb-4">
        <Card><CardHeader title="Assets" actions={<b className="tabular">{inr(assets)}</b>} /><CardContent>
          <KV label="Cash & bank (all accounts)">{inr(cashBank)}</KV><KV label="Gold loans (receivable)">{inr(recv)}</KV>
          <KV className="border-t border-border font-semibold" label="Total assets">{inr(assets)}</KV></CardContent></Card>
        <Card><CardHeader title="Liabilities & equity" actions={<b className="tabular">{inr(assets)}</b>} /><CardContent>
          <KV label="Bank borrowing (repledge)">{inr(borrow)}</KV><KV label="Equity / net worth (balancing)">{inr(assets - borrow)}</KV>
          <KV className="border-t border-border font-semibold" label="Liabilities + equity">{inr(assets)}</KV></CardContent></Card>
      </Grid>
      <Badge tone="success" dot className="h-auto whitespace-normal">Total assets {inr(assets)} = liabilities + equity {inr(assets)} — balanced</Badge>
    </ReportShell>
  );
}

export const IncomePage = withGold(function IncomePage({ db }: P) {
  const [r, setR] = React.useState<Range>({ from: monthStart(db), to: db.businessDate });
  const d = incomeData(db, r.from, r.to);
  const act = activeG(db);
  const pm = projMonthly(act);
  const net = d.income - d.expense;
  return (
    <>
      <PageHeader title="Income & Profit Analytics" description="Gold loan income, expenses and projections for a period." />
      <RangeBar value={r} onApply={setR} />
      <Grid cols={2} className="mb-4">
        <Card><CardHeader title="Gold loan income — period" /><CardContent>
          <KV label="Interest collected"><span className="text-success">{inr(d.interest)}</span></KV><KV label="Penalty collected"><span className="text-warning">{inr(d.penalty)}</span></KV>
          <KV label="Processing fee">{inr(d.pf)}</KV>{d.fcl > 0 && <KV label="Pre-closure charges">{inr(d.fcl)}</KV>}
          <KV className="border-t border-border font-semibold" label="Total gold income">{inr(d.income)}</KV>
          <KV className="mt-2" label="Portfolio (outstanding)">{inr(sumK(act, outP))}</KV><KV label="Projected monthly interest">{inr(pm)}</KV></CardContent></Card>
        <Card><CardHeader title="Expenses & repledge — period" /><CardContent>
          <KV label="Bank interest paid"><span className="text-danger">{inr(d.bankInt)}</span></KV><KV label="Repledge fees (proc + appraiser)"><span className="text-danger">{inr(d.bankFee)}</span></KV>
          <KV label="Auction write-off (principal loss)"><span className="text-danger">{inr(d.loss)}</span></KV>
          <KV className="border-t border-border font-semibold" label="Total expense"><span className="text-danger">{inr(d.expense)}</span></KV></CardContent></Card>
      </Grid>
      <Card className="mb-4"><CardHeader title="Combined P&L summary" /><CardContent className="grid gap-x-10 md:grid-cols-2">
        <div><KV label="Gold income">{inr(d.income)}</KV><KV label="Total income">{inr(d.income)}</KV></div>
        <div><KV label="Expense (bank interest, fees, write-offs)"><span className="text-danger">{inr(d.expense)}</span></KV>
          <KV label="Net actual profit"><span className={net >= 0 ? "text-success" : "text-danger"}>{inr(net)}</span></KV>
          <KV label="Net projected monthly"><span className="text-success">{inr(pm - projBank(db))}</span></KV></div></CardContent></Card>
      <Card><CardHeader title="Gold loan annual projection" /><CardContent>
        <Grid cols={5}>{[["Monthly", pm], ["Quarterly", pm * 3], ["Half-yearly", pm * 6], ["Annual", pm * 12]].map(([k, v]) => <StatCard key={String(k)} label={String(k)} tone="primary" value={inr(Number(v))} />)}
          <StatCard label="Portfolio" tone="primary" value={lakh(sumK(act, outP))} /></Grid></CardContent></Card>
    </>
  );
});

export const ForecastPage = withGold(function ForecastPage({ db }: P) {
  const g = gold(db);
  const act = activeG(db);
  const pm = projMonthly(act);
  const pb = projBank(db);
  const rpl = g.batches.filter((b) => b.status === "Active");
  const t = db.businessDate;
  const m3 = incomeData(db, addDays(t, -90), t);
  const rl = rpl.flatMap((b) => b.loanIds.map((id) => loanById(db, id)).filter((l) => !!l));
  const rg = sumK(rl, (l) => itemsWeight(l?.items ?? []));
  const tg = sumK(act, (l) => itemsWeight(l.items));
  const live = g.payments.filter((p) => !p.reversed);
  const repledged = sumK(rpl, "disbursed");
  return (
    <>
      <PageHeader title="Income Prediction & Analytics" description="Projected gold loan income against bank interest expense." meta={<Badge>Gold only</Badge>} />
      <Grid cols={4} className="mb-4">
        <StatCard label="Active loans" value={act.length} sub={`Portfolio ${lakh(sumK(act, totalLoanAmt))}`} />
        <StatCard label="Monthly interest (projected)" value={inr(pm)} sub={`Annual ${inr(pm * 12)}`} />
        <StatCard label="Bank interest expense" tone="danger" value={inr(pb)} sub={`Repledge exposure ${lakh(repledged)}`} />
        <StatCard label="Net monthly income" tone="success" value={inr(pm - pb)} sub={`Annual ${inr((pm - pb) * 12)}`} />
      </Grid>
      <Grid cols={2} className="mb-4">
        <Card><CardHeader title="Income breakdown" /><CardContent>
          <KV label="Total portfolio">{inr(sumK(act, totalLoanAmt))}</KV><KV label="Total outstanding">{inr(sumK(act, outP))}</KV><KV label="Monthly interest income (proj.)">{inr(pm)}</KV>
          <KV label="Annual interest income (proj.)">{inr(pm * 12)}</KV><KV label="Interest collected (all time)">{inr(sumK(live, "interest"))}</KV><KV label="Penalty collected (all time)">{inr(sumK(live, "penalty"))}</KV>
          <KV className="border-t border-border font-semibold" label="Actual collected (last 3m)">{inr(m3.interest + m3.penalty + m3.pf)}</KV></CardContent></Card>
        <Card><CardHeader title="Expense & repledge" /><CardContent>
          <KV label="Repledged loans">{rl.length}</KV><KV label="Repledged amount">{inr(repledged)}</KV><KV label="Monthly bank interest (expense)"><span className="text-danger">{inr(pb)}</span></KV>
          <KV label="Annual bank interest (expense)"><span className="text-danger">{inr(pb * 12)}</span></KV><KV label="Net monthly income"><span className="text-success">{inr(pm - pb)}</span></KV>
          <KV className="border-t border-border font-semibold" label="Net annual projection">{inr((pm - pb) * 12)}</KV></CardContent></Card>
      </Grid>
      <Card><CardHeader title="Gold portfolio metrics" /><CardContent>
        <Grid cols={4}>
          <StatCard label="Total pledged gold" tone="primary" value={`${fx(tg)}g`} /><StatCard label="Repledged gold" value={`${fx(rg)}g`} />
          <StatCard label="In-house gold" value={`${fx(tg - rg)}g`} /><StatCard label="Repledge %" value={`${tg ? ((rg / tg) * 100).toFixed(1) : "0.0"}%`} />
        </Grid></CardContent></Card>
    </>
  );
});

export const AnalyticsPage = withGold(function AnalyticsPage({ db }: P) {
  const t = db.businessDate;
  const [r, setR] = React.useState<Range>({ from: addDays(t, -29), to: t });
  const act = activeG(db);
  const nl = loansIn(db, r.from, r.to);
  const pays = paysIn(db, r.from, r.to);
  const inc = incomeData(db, r.from, r.to);
  const od = withOd(db, act);
  const odAmt = sumK(od, (x) => x.d.od);
  const closed = gold(db).loans.filter((l) => l.status === "Closed" && (l.closedOn ?? "") >= r.from && (l.closedOn ?? "") <= r.to);
  const out = sumK(act, outP);
  const odOut = sumK(od, (x) => outP(x.l));
  const months = Array.from({ length: 12 }, (_, k) => {
    const dt = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1 - (11 - k), 1));
    const ym = dt.toISOString().slice(0, 7);
    return { lab: `${MONTHS[dt.getUTCMonth()]} ${String(dt.getUTCFullYear()).slice(2)}`, dis: sumK(loansIn(db, `${ym}-01`, `${ym}-31`), totalLoanAmt), col: sumK(paysIn(db, `${ym}-01`, `${ym}-31`), "total") };
  });
  return (
    <>
      <PageHeader title="Gold Analytics" description="Disbursements, collections and branch performance." />
      <RangeBar value={r} onApply={setR} />
      <Grid cols={4} className="mb-4">
        <StatCard label="Active loans" value={act.length} />
        <StatCard label="Total portfolio" value={lakh(sumK(act, totalLoanAmt))} sub="Disbursed" />
        <StatCard label="Gold outstanding" value={lakh(out)} sub="Balance due" />
        <StatCard label="Overdue" tone={od.length ? "danger" : "default"} value={inr(odAmt)} sub={od.length ? `${od.length} loans` : "All clear"} />
      </Grid>
      <Grid cols={5} className="mb-4">
        <StatCard label="New loans" value={nl.length} sub={`${inr(sumK(nl, totalLoanAmt))} disbursed`} />
        <StatCard label="Collections" value={lakh(sumK(pays, "total"))} sub={`${pays.length} payments`} />
        <StatCard label="Interest income" value={inr(inc.interest)} sub="Revenue" />
        <StatCard label="Penalty income" value={inr(inc.penalty)} sub="Overdue" />
        <StatCard label="Loans closed" value={closed.length} sub="In period" />
      </Grid>
      <div className="mb-4 grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Monthly trend" description="Disbursements vs collections, last 12 months" />
          <CardContent>
            <TrendChart points={months.map((m) => ({ lab: m.lab, a: m.dis, b: m.col }))} aLabel="Disbursed" bLabel="Collected" />
          </CardContent>
        </Card>
        <Card><CardHeader title="Portfolio summary" /><CardContent>
          <KV label="Active portfolio"><span className="text-success">{out ? (((out - odOut) / out) * 100).toFixed(1) : "100"}%</span></KV>
          <KV label="Overdue portfolio"><span className="text-danger">{out ? ((odOut / out) * 100).toFixed(1) : "0.0"}%</span></KV>
          <KV label="Principal collected (period)">{inr(sumK(pays, "principal"))}</KV><KV label="Interest collected (period)">{inr(inc.interest)}</KV>
          <KV label="Overdue amount (all)">{inr(odAmt)}</KV><KV label="Net cash flow (period)">{inr(sumK(pays, "total") - sumK(nl, (l) => l.amount - l.pf))}</KV></CardContent></Card>
      </div>
      <Card>
        <CardHeader title="Branch performance — gold" />
        <CardContent>
          <DataTable name="gold-branch-performance" compact exportable={false} searchable={false} rows={db.branches.filter((b) => b.active)} getRowId={(b) => b.id}
            columns={[
              { id: "b", header: "Branch", accessor: (b) => b.name }, { id: "t", header: "Type", accessor: (b) => b.type },
              { id: "a", header: "Active", align: "right", accessor: (b) => act.filter((l) => l.branchId === b.id).length },
              { id: "o", header: "Overdue", align: "right", accessor: (b) => od.filter((x) => x.l.branchId === b.id).length },
              { id: "p", header: "Portfolio", align: "right", accessor: (b) => sumK(act.filter((l) => l.branchId === b.id), totalLoanAmt), cell: (b) => inr(sumK(act.filter((l) => l.branchId === b.id), totalLoanAmt)) },
              { id: "os", header: "Outstanding", align: "right", accessor: (b) => sumK(act.filter((l) => l.branchId === b.id), outP), cell: (b) => inr(sumK(act.filter((l) => l.branchId === b.id), outP)) },
              { id: "pl", header: "Period loans", align: "right", accessor: (b) => nl.filter((l) => l.branchId === b.id).length },
              { id: "pc", header: "Period collections", align: "right", accessor: (b) => sumK(pays.filter((p) => loanById(db, p.loanId)?.branchId === b.id), "total"), cell: (b) => inr(sumK(pays.filter((p) => loanById(db, p.loanId)?.branchId === b.id), "total")) },
            ]} />
        </CardContent>
      </Card>
    </>
  );
});

const withOd = (db: DB, ls: ReturnType<typeof activeG>) => ls.map((l) => ({ l, d: dues(db, l) })).filter((x) => x.d.odNow);
