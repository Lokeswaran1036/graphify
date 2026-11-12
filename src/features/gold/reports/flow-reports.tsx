"use client";

import * as React from "react";
import type { DB } from "@/lib/types";
import { branchName, staffName } from "@/lib/engine";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Field, Select } from "@/components/ui/form";
import { addDays, inr, num } from "@/lib/utils";
import { PURITIES, gold, intAccrued, itemsWeight, loanById, outP, payList, purRate, ratio, sumLoanPay, valueNow } from "../lib/engine";
import type { GoldLoan } from "../lib/types";
import { GoldStatusBadge, fx, itemsTxt, memberMobile, p1, sumK } from "../registers/bits";
import { payColumns, payFooter } from "../registers/pay-columns";
import { printReceipt } from "../registers/print";
import { incomeData, loansIn, monthStart, paysIn } from "./lib";
import { RangeBar, ReportShell, dateCol, loanCol, memberCol, moneyCol, numCol, type Range } from "./report-ui";

type P = { db: DB };

export function DailyReport({ db }: P) {
  const [r, setR] = React.useState<Range>({ from: monthStart(db), to: db.businessDate });
  const pays = paysIn(db, r.from, r.to).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <ReportShell title="Daily Collection" filters={<RangeBar value={r} onApply={setR} />} kpis={[
      { label: "Receipts", value: pays.length }, { label: "Principal", value: inr(sumK(pays, "principal")) }, { label: "Interest", value: inr(sumK(pays, "interest")) },
      { label: "Penalty", value: inr(sumK(pays, "penalty")) }, { label: "Total collected", value: inr(sumK(pays, "total")) },
    ]}>
      <DataTable<(typeof pays)[number]> name="gold-daily-collection" rows={pays} getRowId={(p) => p.id} footer={payFooter} columns={payColumns(db, { onPrint: (p) => printReceipt(db, p) })} />
    </ReportShell>
  );
}

export function DisbursementReport({ db }: P) {
  const [r, setR] = React.useState<Range>({ from: monthStart(db), to: db.businessDate });
  const ls = loansIn(db, r.from, r.to).sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
  return (
    <ReportShell title="Disbursement Report" filters={<RangeBar value={r} onApply={setR} />} kpis={[
      { label: "Loans disbursed", value: ls.length }, { label: "Total amount", value: inr(sumK(ls, "amount")) },
      { label: "Proc fees collected", value: inr(sumK(ls, "pf")) }, { label: "Total gold weight", value: `${fx(sumK(ls, (l) => itemsWeight(l.items)), 2)}g` },
    ]}>
      <DataTable<(typeof ls)[number]> name="gold-disbursement-report" rows={ls} getRowId={(l) => l.id}
        footer={(rs) => ({ loan: "Total", amount: inr(sumK(rs, "amount")), gv: inr(sumK(rs, "goldValue")), wt: fx(sumK(rs, (l) => itemsWeight(l.items)), 2), pf: inr(sumK(rs, "pf")) })}
        columns={[
          loanCol<GoldLoan>((l) => l), dateCol("date", "Date", (l) => l.date), memberCol(db, (l) => l.memberId),
          { id: "mobile", header: "Mobile", accessor: (l) => memberMobile(db, l.memberId) }, { id: "br", header: "Branch", accessor: (l) => branchName(db, l.branchId) },
          { id: "staff", header: "Staff", accessor: (l) => staffName(db, l.staffId) },
          moneyCol("amount", "Loan amt", (l) => l.amount), moneyCol("gv", "Gold value", (l) => l.goldValue),
          numCol("ltv", "LTV%", (l) => ratio(l.amount, l.goldValue), (l) => p1(ratio(l.amount, l.goldValue))), numCol("rate", "Rate%", (l) => num(l.rate), (l) => `${num(l.rate).toFixed(2)}%`),
          numCol("wt", "Wt (g)", (l) => itemsWeight(l.items), (l) => fx(itemsWeight(l.items), 2)), moneyCol("pf", "Proc fee", (l) => l.pf), dateCol("due", "Due date", (l) => l.due),
          { id: "st", header: "Status", accessor: (l) => l.status, cell: (l) => <GoldStatusBadge status={l.status} /> },
        ]} />
    </ReportShell>
  );
}

export function InterestIncomeReport({ db }: P) {
  const [r, setR] = React.useState<Range>({ from: monthStart(db), to: db.businessDate });
  const d = incomeData(db, r.from, r.to);
  const from1 = addDays(r.from, -1);
  const rows = gold(db).loans.map((l) => {
    const act = { ...l, status: "Active" as const };
    const col = payList(db, l).filter((p) => p.date >= r.from && p.date <= r.to);
    return {
      l, acc: Math.max(0, intAccrued(db, act, r.to < (l.closedOn || "9999") ? r.to : (l.closedOn as string)) - intAccrued(db, act, from1 > l.date ? from1 : l.date)),
      col: sumK(col, "interest"), pen: sumK(col, "penalty"),
    };
  }).filter((x) => x.acc || x.col || x.pen);
  return (
    <ReportShell title="Interest Income" filters={<RangeBar value={r} onApply={setR} />} kpis={[
      { label: "Interest accrued", value: inr(sumK(rows, "acc")) }, { label: "Interest collected", value: inr(d.interest) },
      { label: "Penalty collected", value: inr(d.penalty) }, { label: "Processing fees", value: inr(d.pf) },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-interest-income" rows={rows} getRowId={(x) => x.l.id}
        columns={[
          loanCol((x) => x.l), memberCol(db, (x) => x.l.memberId), moneyCol("acc", "Interest accrued", (x) => x.acc), moneyCol("col", "Interest collected", (x) => x.col),
          moneyCol("pen", "Penalty collected", (x) => x.pen),
          numCol("gap", "Collection gap", (x) => x.acc - x.col, (x) => <span className={x.acc - x.col > 0 ? "text-danger" : "text-success"}>{inr(x.acc - x.col)}</span>),
        ]} />
    </ReportShell>
  );
}

export function HistoryReport({ db }: P) {
  const [mid, setMid] = React.useState("");
  const m = db.members.find((x) => x.id === mid);
  const g = gold(db);
  const ls = m ? g.loans.filter((l) => l.memberId === m.id) : [];
  const ps = m ? g.payments.filter((p) => p.memberId === m.id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const filters = (
    <Card className="mb-4 p-4">
      <Field label="Customer" className="max-w-sm"><Select value={mid} onValueChange={setMid} placeholder="Select customer" options={db.members.map((x) => ({ value: x.id, label: `${x.name} · ${x.mobile || x.code}` }))} /></Field>
    </Card>
  );
  return (
    <ReportShell title="Customer History" filters={filters} kpis={m ? [
      { label: "Loans (lifetime)", value: ls.length }, { label: "Active", value: ls.filter((l) => l.status === "Active").length },
      { label: "Outstanding", value: inr(sumK(ls.filter((l) => l.status === "Active"), outP)) }, { label: "Total paid", value: inr(sumK(ps.filter((p) => !p.reversed), "total")) },
    ] : undefined}>
      {m ? (
        <div className="space-y-6">
          <DataTable<(typeof ls)[number]> name="customer-gold-loans" searchable={false} rows={ls} getRowId={(l) => l.id} columns={[
            loanCol<GoldLoan>((l) => l), dateCol("date", "Date", (l) => l.date), moneyCol("amt", "Amount", (l) => l.amount), moneyCol("out", "Outstanding", (l) => outP(l)),
            { id: "items", header: "Items", accessor: (l) => itemsTxt(l) }, moneyCol("int", "Interest paid", (l) => sumLoanPay(db, l, "interest")),
            { id: "st", header: "Status", accessor: (l) => l.status, cell: (l) => <GoldStatusBadge status={l.status} /> },
          ]} />
          <DataTable<(typeof ps)[number]> name="customer-gold-payments" searchable={false} rows={ps} getRowId={(p) => p.id} columns={payColumns(db, { onPrint: (p) => printReceipt(db, p) })} />
        </div>
      ) : <Card className="p-10 text-center text-sm text-muted-foreground">Select a customer to see the complete history.</Card>}
    </ReportShell>
  );
}

export function ValuationReport({ db }: P) {
  const act = gold(db).loans.filter((l) => l.status === "Active");
  const rows = act.map((l) => ({ l, v: valueNow(db, l), o: outP(l) }));
  const byP = PURITIES.map((pu) => {
    const its = act.flatMap((l) => l.items).filter((i) => i.purity === pu);
    return { pu, w: sumK(its, "net"), v: Math.round(sumK(its, (i) => i.net * purRate(db, pu))) };
  }).filter((x) => x.w);
  const chg = sumK(rows, "v") - sumK(rows, (x) => x.l.goldValue);
  return (
    <ReportShell title="Gold Valuation" kpis={[
      { label: "Pledged gold", value: `${fx(sumK(rows, (x) => itemsWeight(x.l.items)), 3)}g` }, { label: "Market value (today)", value: inr(sumK(rows, "v")) },
      { label: "Appraised at pledge", value: inr(sumK(rows, (x) => x.l.goldValue)) }, { label: "Valuation change", value: inr(chg), tone: chg >= 0 ? "success" : "danger" },
    ]}>
      <div className="space-y-4">
        <DataTable<(typeof byP)[number]> name="gold-valuation-purity" compact exportable={false} searchable={false} rows={byP} getRowId={(x) => x.pu} columns={[
          { id: "pu", header: "Purity", accessor: (x) => `${x.pu} Carat` }, numCol("w", "Net weight", (x) => x.w, (x) => `${fx(x.w)}g`),
          numCol("rate", "Rate ₹/g", (x) => purRate(db, x.pu), (x) => inr(purRate(db, x.pu), 2)), moneyCol("v", "Value", (x) => x.v),
        ]} />
        <DataTable<(typeof rows)[number]> name="gold-valuation" rows={rows} getRowId={(x) => x.l.id} columns={[
          loanCol((x) => x.l), memberCol(db, (x) => x.l.memberId), { id: "items", header: "Items", accessor: (x) => itemsTxt(x.l) },
          numCol("nw", "Net wt (g)", (x) => itemsWeight(x.l.items), (x) => fx(itemsWeight(x.l.items))), moneyCol("ap", "Appraised", (x) => x.l.goldValue),
          moneyCol("v", "Market value", (x) => x.v), moneyCol("o", "Outstanding", (x) => x.o),
          numCol("cu", "Cushion", (x) => x.v - x.o, (x) => <span className={x.v - x.o < 0 ? "text-danger" : "text-success"}>{inr(x.v - x.o)}</span>),
        ]} />
      </div>
    </ReportShell>
  );
}

export function InventoryReport({ db }: P) {
  const rows = gold(db).loans.filter((l) => l.status === "Active").flatMap((l) => l.items.map((i, k) => ({ l, i, k, bt: l.batchId ? gold(db).batches.find((b) => b.id === l.batchId && (b.status === "Active" || b.status === "Initiated")) : undefined })));
  const inH = rows.filter((r) => !r.bt);
  const rp = rows.filter((r) => r.bt);
  return (
    <ReportShell title="Gold Inventory" kpis={[
      { label: "Items held", value: rows.length }, { label: "In-house (vault)", value: `${fx(sumK(inH, (r) => r.i.net))}g` },
      { label: "Repledged (with bank)", value: `${fx(sumK(rp, (r) => r.i.net))}g` }, { label: "Total net weight", value: `${fx(sumK(rows, (r) => r.i.net))}g` },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-inventory" rows={rows} getRowId={(r) => `${r.l.id}-${r.k}`} columns={[
        loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), { id: "item", header: "Item", accessor: (r) => r.i.type }, { id: "pu", header: "Purity", accessor: (r) => `${r.i.purity}ct` },
        numCol("pcs", "Pcs", (r) => r.i.pieces), numCol("gr", "Gross (g)", (r) => r.i.gross, (r) => fx(r.i.gross)), numCol("net", "Net (g)", (r) => r.i.net, (r) => fx(r.i.net)),
        { id: "pk", header: "Packet", accessor: (r) => r.l.packet || "—" },
        { id: "loc", header: "Location", accessor: (r) => (r.bt ? `Repledged — ${r.bt.bankName}` : "In-house vault"), cell: (r) => (r.bt ? <Badge tone="primary">Repledged — {r.bt.bankName}</Badge> : <Badge tone="success">In-house vault</Badge>) },
      ]} />
    </ReportShell>
  );
}

export function AuctionPlReport({ db }: P) {
  const g = gold(db);
  const rows = g.auctions.slice().reverse().map((a) => ({ a, l: loanById(db, a.loanId), net: a.interest + a.penalty - (a.lossP || 0) }));
  const net = sumK(rows, "net");
  return (
    <ReportShell title="Auction P&L" kpis={[
      { label: "Auctions", value: rows.length }, { label: "Sale proceeds", value: inr(sumK(g.auctions, "sale")) },
      { label: "Surplus to customers", value: inr(sumK(g.auctions, "surplus")) }, { label: "Net P&L", value: inr(net), tone: net >= 0 ? "success" : "danger" },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-auction-pl" rows={rows} getRowId={(r) => r.a.id} columns={[
        { id: "no", header: "Auction No", accessor: (r) => r.a.no }, dateCol("date", "Date", (r) => r.a.date), loanCol((r) => r.l), { id: "buyer", header: "Buyer", accessor: (r) => r.a.buyer },
        numCol("w", "Weight", (r) => r.a.weight, (r) => `${fx(r.a.weight)}g`), moneyCol("p", "Principal", (r) => r.a.principal), moneyCol("d", "Total dues", (r) => r.a.dues),
        moneyCol("s", "Sale amount", (r) => r.a.sale), moneyCol("su", "Surplus", (r) => r.a.surplus), moneyCol("sh", "Shortfall", (r) => r.a.shortfall),
        numCol("net", "Net P&L", (r) => r.net, (r) => <b className={r.net >= 0 ? "text-success" : "text-danger"}>{inr(r.net)}</b>),
      ]} />
    </ReportShell>
  );
}
