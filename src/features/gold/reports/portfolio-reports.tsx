"use client";

import * as React from "react";
import { Search } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import type { DB } from "@/lib/types";
import { branchName } from "@/lib/engine";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { Field, Input } from "@/components/ui/form";
import { cn, dshort, inr, money, num } from "@/lib/utils";
import { activeBatchOf, activeG, curLtv, dues, gold, itemsWeight, ltvBand, odBucket, outP, payList, purRate, ratio, valueNow } from "../lib/engine";
import type { GoldLoan } from "../lib/types";
import { AuctionDialog } from "../registers/auction-dialog";
import { GoldStatusBadge, fx, memberMobile, p1, sumK } from "../registers/bits";
import { NoticeDialog } from "../registers/notice-dialog";
import { lastPaymentDate, valueAt, withDues } from "./lib";
import { ReportShell, dateCol, loanCol, memberCol, moneyCol, numCol } from "./report-ui";

type P = { db: DB };
const bucketTone = (d: number): Tone => (d > 90 ? "danger" : "warning");

export function OutstandingReport({ db }: P) {
  const rows = withDues(db, activeG(db));
  return (
    <ReportShell title="Loan Outstanding" kpis={[
      { label: "Active loans", value: rows.length }, { label: "Principal outstanding", value: inr(sumK(rows, (x) => x.d.P)) },
      { label: "Interest accrued (unpaid)", value: inr(sumK(rows, (x) => x.d.I)) }, { label: "Total receivable", value: inr(sumK(rows, (x) => x.d.total)) },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-loan-outstanding" rows={rows} getRowId={(r) => r.l.id}
        footer={(rs) => ({ loan: `Total (${rs.length})`, P: inr(sumK(rs, (x) => x.d.P)), I: inr(sumK(rs, (x) => x.d.I)), pen: inr(sumK(rs, (x) => x.d.pen)), total: inr(sumK(rs, (x) => x.d.total)), g: fx(sumK(rs, (x) => itemsWeight(x.l.items)), 2) })}
        columns={[
          loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), dateCol("date", "Loan date", (r) => r.l.date), dateCol("due", "Due date", (r) => r.l.due),
          moneyCol("P", "Principal O/S", (r) => r.d.P), moneyCol("I", "Interest due", (r) => r.d.I), moneyCol("pen", "Penalty", (r) => r.d.pen), moneyCol("total", "Total O/S", (r) => r.d.total, true),
          numCol("g", "Gold (g)", (r) => itemsWeight(r.l.items), (r) => fx(itemsWeight(r.l.items), 2)), numCol("rate", "Rate", (r) => num(r.l.rate), (r) => `${num(r.l.rate).toFixed(2)}%`),
        ]} />
    </ReportShell>
  );
}

export function OverdueReport({ db }: P) {
  const rows = withDues(db, activeG(db)).filter((x) => x.d.odNow).sort((a, b) => b.d.odDays - a.d.odDays);
  return (
    <ReportShell title="Overdue Report" kpis={["1–30", "31–60", "61–90", "90+"].map((b) => {
      const s = rows.filter((x) => odBucket(x.d.odDays) === b);
      return { label: `${b} days`, value: `${s.length} loans`, sub: inr(sumK(s, (x) => x.d.od)), tone: b === "90+" ? "danger" as const : undefined };
    })}>
      <DataTable<(typeof rows)[number]> name="gold-overdue" rows={rows} getRowId={(r) => r.l.id}
        columns={[
          loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), { id: "mobile", header: "Mobile", accessor: (r) => memberMobile(db, r.l.memberId) }, dateCol("due", "Due date", (r) => r.l.due),
          numCol("od", "Overdue days", (r) => r.d.odDays, (r) => <b className="text-danger">{r.d.odDays}</b>),
          { id: "bucket", header: "Bucket", accessor: (r) => odBucket(r.d.odDays), cell: (r) => <Badge tone={bucketTone(r.d.odDays)}>{odBucket(r.d.odDays)}</Badge> },
          moneyCol("P", "Principal", (r) => r.d.P), moneyCol("I", "Interest", (r) => r.d.I), moneyCol("pen", "Penalty", (r) => r.d.pen), moneyCol("total", "Total overdue", (r) => r.d.total, true),
        ]} />
    </ReportShell>
  );
}

/** LTV and High-risk reports share the what-if gold-rate filter. */
export function LtvReport({ db, risk }: P & { risk: boolean }) {
  const [draft, setDraft] = React.useState({ c22: "", c24: "", minLtv: "75", minOd: "30" });
  const [f, setF] = React.useState(draft);
  const set = (k: keyof typeof draft, v: string) => setDraft((o) => ({ ...o, [k]: v }));
  const all = activeG(db).map((l) => { const v = valueAt(db, l, f), o = outP(l); return { l, d: dues(db, l), v, o, ltv: v ? (o / v) * 100 : 0 }; });
  const filters = (
    <Card className="mb-4 p-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setF(draft); }}>
        <Field label="22CT ₹/G" className="w-32"><Input type="number" value={draft.c22} placeholder={String(purRate(db, "22"))} onChange={(e) => set("c22", e.target.value)} /></Field>
        <Field label="24CT ₹/G" className="w-32"><Input type="number" value={draft.c24} placeholder={String(purRate(db, "24"))} onChange={(e) => set("c24", e.target.value)} /></Field>
        {risk && <Field label="Min LTV %" className="w-28"><Input type="number" value={draft.minLtv} onChange={(e) => set("minLtv", e.target.value)} /></Field>}
        {risk && <Field label="Min overdue days" className="w-36"><Input type="number" value={draft.minOd} onChange={(e) => set("minOd", e.target.value)} /></Field>}
        <Button type="submit"><Search /> Filter</Button>
      </form>
    </Card>
  );
  if (!risk) {
    const bands: Record<string, typeof all> = { Safe: [], Caution: [], Warning: [], Critical: [] };
    all.forEach((r) => bands[ltvBand(r.ltv).label].push(r));
    return (
      <ReportShell title="LTV Report" filters={filters} kpis={[
        { label: "Total loans", value: all.length },
        { label: "LTV caution — 60–75%", value: bands.Caution.length, sub: inr(sumK(bands.Caution, "o")) },
        { label: "LTV warning — 75–90%", value: bands.Warning.length, sub: inr(sumK(bands.Warning, "o")) },
        { label: "LTV critical — >90%", value: bands.Critical.length, sub: inr(sumK(bands.Critical, "o")), tone: bands.Critical.length ? "danger" : undefined },
      ]}>
        <DataTable<(typeof all)[number]> name="gold-ltv-report" rows={[...all].sort((a, b) => b.ltv - a.ltv)} getRowId={(r) => r.l.id}
          columns={[
            loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), { id: "br", header: "Branch", accessor: (r) => branchName(db, r.l.branchId) },
            { id: "st", header: "Status", accessor: (r) => r.l.status, cell: (r) => <GoldStatusBadge status={r.l.status} /> },
            moneyCol("o", "Outstanding", (r) => r.o), moneyCol("gv", "Appraised val", (r) => r.l.goldValue), moneyCol("v", "Market val", (r) => r.v),
            numCol("l0", "LTV@Disb", (r) => ratio(r.l.amount, r.l.goldValue), (r) => p1(ratio(r.l.amount, r.l.goldValue))),
            numCol("ltv", "Current LTV", (r) => r.ltv, (r) => <b className={cn(r.ltv > 90 ? "text-danger" : r.ltv > 75 && "text-warning")}>{p1(r.ltv)}</b>),
            numCol("cu", "Cushion ₹", (r) => r.v - r.o, (r) => <span className={r.v - r.o < 0 ? "text-danger" : "text-success"}>{inr(r.v - r.o)}</span>),
            { id: "band", header: "Band", accessor: (r) => ltvBand(r.ltv).label, cell: (r) => { const b = ltvBand(r.ltv); return <Badge tone={b.tone}>{b.label} — {b.range}</Badge>; } },
          ]} />
      </ReportShell>
    );
  }
  const rows = all.filter((r) => r.ltv >= num(f.minLtv) || r.d.odDays >= num(f.minOd)).sort((a, b) => b.ltv - a.ltv);
  const flag = (r: (typeof all)[number]) => (r.d.odDays >= gold(db).settings.auctionDays ? "Auction" : r.ltv >= 90 ? "High" : "Watch");
  return (
    <ReportShell title="High Risk Loans" filters={filters} kpis={[
      { label: "High risk loans", value: rows.length, tone: "danger" }, { label: "Total outstanding", value: inr(sumK(rows, "o")) },
      { label: "Current gold value", value: inr(sumK(rows, "v")) }, { label: "Watch", value: rows.filter((r) => flag(r) === "Watch").length },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-high-risk" rows={rows} getRowId={(r) => r.l.id} rowClassName={() => "bg-danger-soft/40"}
        columns={[
          loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), { id: "mobile", header: "Mobile", accessor: (r) => memberMobile(db, r.l.memberId) },
          { id: "br", header: "Branch", accessor: (r) => branchName(db, r.l.branchId) }, moneyCol("o", "Outstanding", (r) => r.o), moneyCol("v", "Gold value", (r) => r.v),
          numCol("ltv", "LTV%", (r) => r.ltv, (r) => p1(r.ltv)), numCol("od", "Overdue days", (r) => r.d.odDays),
          { id: "flag", header: "Risk flag", accessor: (r) => flag(r), cell: (r) => <Badge tone={flag(r) === "Watch" ? "warning" : "danger"}>{flag(r)}</Badge> },
          { id: "last", header: "Last payment", accessor: (r) => lastPaymentDate(db, r.l) ?? "Never", exportValue: (r) => dshort(lastPaymentDate(db, r.l)), cell: (r) => (lastPaymentDate(db, r.l) ? dshort(lastPaymentDate(db, r.l)) : "Never") },
        ]} />
    </ReportShell>
  );
}

export function PendingReport({ db }: P) {
  const rows = withDues(db, activeG(db)).filter((x) => x.d.I + x.d.pen > 0).sort((a, b) => b.d.I + b.d.pen - (a.d.I + a.d.pen));
  return (
    <ReportShell title="Pending Collection" kpis={[
      { label: "Loans with pending dues", value: rows.length }, { label: "Interest pending", value: inr(sumK(rows, (x) => x.d.I)) },
      { label: "Penalty pending", value: inr(sumK(rows, (x) => x.d.pen)) }, { label: "Total pending", value: inr(sumK(rows, (x) => x.d.I + x.d.pen)) },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-pending-collection" rows={rows} getRowId={(r) => r.l.id}
        columns={[
          loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), { id: "mobile", header: "Mobile", accessor: (r) => memberMobile(db, r.l.memberId) },
          { id: "last", header: "Last payment", accessor: (r) => lastPaymentDate(db, r.l) ?? "Never", exportValue: (r) => dshort(lastPaymentDate(db, r.l)), cell: (r) => (lastPaymentDate(db, r.l) ? dshort(lastPaymentDate(db, r.l)) : "Never") },
          moneyCol("I", "Interest due", (r) => r.d.I), moneyCol("pen", "Penalty due", (r) => r.d.pen), moneyCol("t", "Total pending", (r) => r.d.I + r.d.pen, true),
          { id: "pay", header: "Collect", noExport: true, align: "right", cell: (r) => <Button asChild variant="success" size="sm"><Link href={`/gold/loans/${r.l.id}/pay`}>Pay</Link></Button> },
        ]} />
    </ReportShell>
  );
}

export function RiskReport({ db }: P) {
  const rows = activeG(db).map((l) => {
    const d = dues(db, l), L = curLtv(db, l);
    const sc = Math.min(40, Math.max(0, ((L - 50) / 50) * 40)) + Math.min(40, (Math.max(0, d.odDays) / 90) * 40) + (payList(db, l).length ? 0 : 10) + (d.I > 0 ? Math.min(10, (d.I / Math.max(1, d.P)) * 100) : 0);
    const score = Math.round(Math.min(100, sc));
    return { l, d, L, score, lv: score >= 75 ? "Critical" : score >= 50 ? "High" : score >= 25 ? "Medium" : "Low" };
  }).sort((a, b) => b.score - a.score);
  const cnt = (k: string) => rows.filter((r) => r.lv === k).length;
  const tone = (lv: string): Tone => (lv === "Low" ? "success" : lv === "Medium" ? "warning" : "danger");
  return (
    <ReportShell title="Risk Analysis" description="Risk score 0–100 from LTV, overdue days, payment history and unpaid interest." kpis={[
      { label: "Low", value: cnt("Low") }, { label: "Medium", value: cnt("Medium") },
      { label: "High", value: cnt("High"), tone: cnt("High") ? "danger" : undefined }, { label: "Critical", value: cnt("Critical"), tone: cnt("Critical") ? "danger" : undefined },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-risk-analysis" rows={rows} getRowId={(r) => r.l.id}
        columns={[
          loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), moneyCol("P", "Outstanding", (r) => r.d.P), numCol("ltv", "Current LTV", (r) => r.L, (r) => p1(r.L)),
          numCol("od", "Overdue days", (r) => r.d.odDays), numCol("pm", "Payments made", (r) => payList(db, r.l).length),
          numCol("score", "Risk score", (r) => r.score, (r) => <><b>{r.score}</b>/100</>),
          { id: "lv", header: "Level", accessor: (r) => r.lv, cell: (r) => <Badge tone={tone(r.lv)}>{r.lv}</Badge> },
        ]} />
    </ReportShell>
  );
}

export function NpaReport({ db }: P) {
  const cat = (d: number): [string, number, Tone] => (d <= 90 ? ["Standard", 0.4, "success"] : d <= 365 ? ["Sub-Standard", 15, "warning"] : d <= 1095 ? ["Doubtful", 40, "danger"] : ["Loss", 100, "danger"]);
  const rows = withDues(db, activeG(db)).map((x) => { const c = cat(Math.max(0, x.d.odDays)); return { ...x, c, prov: money((x.d.P * c[1]) / 100) }; });
  const npa = rows.filter((r) => r.c[0] !== "Standard");
  return (
    <ReportShell title="NPA Report" description="Standard 0–90 days (0.4%) · Sub-standard 91–365 days (15%) · Doubtful 366–1095 days (40%) · Loss over 1095 days (100%)." kpis={[
      { label: "NPA loans", value: npa.length, tone: npa.length ? "danger" : undefined }, { label: "NPA amount", value: inr(sumK(npa, (x) => x.d.P)) },
      { label: "GNPA %", value: p1(ratio(sumK(npa, (x) => x.d.P), sumK(rows, (x) => x.d.P))) }, { label: "Provision required", value: inr(sumK(rows, "prov")) },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-npa-report" rows={rows} getRowId={(r) => r.l.id} rowClassName={(r) => (r.c[0] === "Standard" ? undefined : "bg-danger-soft/40")}
        columns={[
          loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), dateCol("due", "Due date", (r) => r.l.due), numCol("od", "Overdue days", (r) => Math.max(0, r.d.odDays)),
          { id: "cat", header: "Category", accessor: (r) => r.c[0], cell: (r) => <Badge tone={r.c[2]}>{r.c[0]}</Badge> },
          moneyCol("P", "Outstanding", (r) => r.d.P), numCol("pp", "Provision %", (r) => r.c[1], (r) => `${r.c[1]}%`), moneyCol("prov", "Provision ₹", (r) => r.prov),
        ]} />
    </ReportShell>
  );
}

export function AuctionEligibleReport({ db }: P) {
  const [days, setDays] = React.useState(String(gold(db).settings.auctionDays));
  const [thr, setThr] = React.useState(days);
  const [notice, setNotice] = React.useState<GoldLoan | null>(null);
  const [auction, setAuction] = React.useState<GoldLoan | null>(null);
  const rows = withDues(db, activeG(db)).filter((x) => x.d.odDays >= num(thr)).sort((a, b) => b.d.odDays - a.d.odDays);
  const filters = (
    <Card className="mb-4 p-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!(num(days) >= 1)) return void toast.error("Enter days ≥ 1"); setThr(days); }}>
        <Field label="Eligible after overdue days" className="w-52"><Input type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} /></Field>
        <Button type="submit"><Search /> Filter</Button>
      </form>
    </Card>
  );
  return (
    <ReportShell title="Auction Eligible" filters={filters} kpis={[
      { label: "Eligible loans", value: rows.length, tone: rows.length ? "danger" : undefined }, { label: "Total dues", value: inr(sumK(rows, (x) => x.d.total)) },
      { label: "Gold market value", value: inr(sumK(rows, (x) => valueNow(db, x.l))) }, { label: "Gold weight", value: `${fx(sumK(rows, (x) => itemsWeight(x.l.items)), 2)}g` },
    ]}>
      <DataTable<(typeof rows)[number]> name="gold-auction-eligible" rows={rows} getRowId={(r) => r.l.id} rowClassName={() => "bg-danger-soft/40"}
        columns={[
          loanCol((r) => r.l), memberCol(db, (r) => r.l.memberId), dateCol("due", "Due date", (r) => r.l.due),
          numCol("od", "Overdue days", (r) => r.d.odDays, (r) => <b className="text-danger">{r.d.odDays}</b>), moneyCol("t", "Total dues", (r) => r.d.total),
          moneyCol("gv", "Gold value", (r) => valueNow(db, r.l)),
          { id: "n", header: "Notice", accessor: (r) => (gold(db).notices.some((n) => n.loanId === r.l.id) ? "Sent" : "None"), cell: (r) => (gold(db).notices.some((n) => n.loanId === r.l.id) ? <Badge tone="success">Sent</Badge> : <Badge tone="warning">None</Badge>) },
          { id: "act", header: "Action", noExport: true, align: "right", cell: (r) => (
            <span className="inline-flex gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setNotice(r.l)}>Notice</Button>
              <Button variant="destructive" size="sm" disabled={!!activeBatchOf(db, r.l)} title={activeBatchOf(db, r.l) ? "Gold is repledged with the bank" : undefined} onClick={() => setAuction(r.l)}>Auction</Button>
            </span>
          ) },
        ]} />
      <NoticeDialog db={db} loan={notice} onClose={() => setNotice(null)} />
      <AuctionDialog db={db} loan={auction} onClose={() => setAuction(null)} />
    </ReportShell>
  );
}
