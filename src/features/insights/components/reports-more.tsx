"use client";

import * as React from "react";
import { useData } from "@/lib/store";
import { activeLoans, loanStats } from "@/lib/engine";
import { inr } from "@/lib/utils";
import { depositsOf, liability } from "@/lib/domain/deposits";
import { groupSavingsTotal } from "@/lib/domain/savings";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader, StatCard } from "@/components/ui/page";
import { sumBy } from "../lib/calc";

const Stats = ({ children }: { children: React.ReactNode }) => <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{children}</div>;
const Rpt = ({ children }: { children: React.ReactNode }) => <Card><CardContent className="pt-4">{children}</CardContent></Card>;
const pct = (n: number, d: number) => (d > 0 ? (n / d) * 100 : 0);

/* ------------------------------------------------------------------ loan-deposit ratio */
export function LdrReport() {
  const db = useData();
  const rows = React.useMemo(
    () =>
      db.branches.map((b) => {
        const port = sumBy(activeLoans(db).filter((l) => l.branchId === b.id), (l) => loanStats(db, l).out);
        const dep = sumBy(depositsOf(db).filter((x) => x.branchId === b.id), (x) => liability(x, db.businessDate));
        const sav = sumBy(db.groups.filter((g) => g.branchId === b.id), (g) => groupSavingsTotal(db, g));
        return { id: b.id, name: b.name, port, dep, sav, ratio: pct(port, dep + sav) };
      }),
    [db],
  );
  const port = sumBy(rows, (r) => r.port);
  const funds = sumBy(rows, (r) => r.dep + r.sav);
  return (
    <>
      <PageHeader title="Loan-deposit ratio" description="Loan portfolio against member deposits and group savings, per branch." />
      <Stats>
        <StatCard label="Loan portfolio" value={inr(port)} />
        <StatCard label="Member deposits" value={inr(sumBy(rows, (r) => r.dep))} />
        <StatCard label="Group savings" value={inr(sumBy(rows, (r) => r.sav))} />
        <StatCard label="Overall ratio" value={funds ? `${pct(port, funds).toFixed(0)}%` : "No deposits"} />
      </Stats>
      <Rpt>
        <DataTable
          name="loan-deposit-ratio"
          rows={rows}
          getRowId={(r) => r.id}
          columns={[
            { id: "n", header: "Branch", accessor: (r) => r.name },
            { id: "p", header: "Loan portfolio", align: "right", accessor: (r) => r.port, cell: (r) => inr(r.port) },
            { id: "d", header: "Member deposits (FD/RD)", align: "right", accessor: (r) => r.dep, cell: (r) => inr(r.dep) },
            { id: "s", header: "Group savings", align: "right", accessor: (r) => r.sav, cell: (r) => inr(r.sav) },
            { id: "r", header: "Loans per ₹100 of deposits", align: "right", accessor: (r) => +r.ratio.toFixed(1), cell: (r) => (r.dep + r.sav ? `₹${r.ratio.toFixed(0)}` : "–"), exportValue: (r) => (r.dep + r.sav ? r.ratio.toFixed(1) : "") },
          ]}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ priority sector lending */
const SECTORS: [string, RegExp][] = [
  ["Agriculture and allied", /agri|farm|dairy|livestock|cattle|crop|poultry|fish/i],
  ["Education", /educat|school|college|study|tuition/i],
  ["Housing and sanitation", /hous|home|repair|toilet|sanit|water/i],
  ["Micro-enterprise and trade", /business|trade|shop|vend|income generation|igl|enterprise|msme|tailor|shg/i],
];
const OTHER = "Other purposes";
export const sectorOf = (purpose: string) => SECTORS.find(([, rx]) => rx.test(purpose))?.[0] ?? OTHER;

export function PslReport() {
  const db = useData();
  const rows = React.useMemo(() => {
    const m = new Map<string, { n: number; port: number }>();
    [...SECTORS.map(([s]) => s), OTHER].forEach((s) => m.set(s, { n: 0, port: 0 }));
    activeLoans(db).forEach((l) => {
      const e = m.get(sectorOf(l.purpose || ""))!;
      e.n += 1;
      e.port += loanStats(db, l).out;
    });
    return [...m.entries()].map(([sector, v]) => ({ sector, ...v }));
  }, [db]);
  const total = sumBy(rows, (r) => r.port);
  const priority = sumBy(rows.filter((r) => r.sector !== OTHER), (r) => r.port);
  return (
    <>
      <PageHeader title="Priority sector lending" description="Outstanding portfolio grouped by the purpose recorded on each loan. Purposes are matched by keyword, so check the Other purposes row." />
      <Stats>
        <StatCard label="Portfolio" value={inr(total)} />
        <StatCard label="Priority-sector purposes" value={inr(priority)} />
        <StatCard label="Priority share" value={total ? `${pct(priority, total).toFixed(1)}%` : "–"} />
        <StatCard label="Other purposes" value={inr(total - priority)} />
      </Stats>
      <Rpt>
        <DataTable
          name="priority-sector-lending"
          rows={rows}
          getRowId={(r) => r.sector}
          columns={[
            { id: "s", header: "Sector", accessor: (r) => r.sector },
            { id: "n", header: "Active loans", align: "right", accessor: (r) => r.n },
            { id: "p", header: "Outstanding", align: "right", accessor: (r) => r.port, cell: (r) => inr(r.port) },
            { id: "sh", header: "Share", align: "right", accessor: (r) => +pct(r.port, total).toFixed(1), cell: (r) => `${pct(r.port, total).toFixed(1)}%`, exportValue: (r) => `${pct(r.port, total).toFixed(1)}%` },
          ]}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ regulatory returns */
export function RegulatoryReturnsReport() {
  const db = useData();
  const data = React.useMemo(() => {
    const act = activeLoans(db).map((l) => ({ l, s: loanStats(db, l) }));
    const port = sumBy(act, (r) => r.s.out);
    const bucket = (min: number, max: number) => act.filter((r) => r.s.odDays >= min && r.s.odDays < max);
    const par = (days: number) => sumBy(act.filter((r) => r.s.odDays >= days), (r) => r.s.out);
    const od90 = bucket(90, 180);
    const od180 = bucket(180, 1e9);
    const specific = 0.5 * sumBy(od90, (r) => r.s.overdue) + sumBy(od180, (r) => r.s.overdue);
    const general = 0.01 * port;
    return {
      port, borrowers: new Set(act.map((r) => r.l.memberId)).size, loans: act.length,
      par1: par(1), par30: par(30), par60: par(60), par90: par(90),
      od90: sumBy(od90, (r) => r.s.overdue), od180: sumBy(od180, (r) => r.s.overdue), specific, general, required: Math.max(general, specific),
      disbursed: sumBy(db.loans.filter((l) => l.status !== "Voided"), (l) => l.amount),
      collected: sumBy(db.payments, (p) => p.total),
    };
  }, [db]);
  const par = (v: number) => `${inr(v)} · ${pct(v, data.port).toFixed(2)}%`;
  const rows = [
    ["Active borrowers", String(data.borrowers)],
    ["Active loans", String(data.loans)],
    ["Gross loan portfolio (outstanding principal)", inr(data.port)],
    ["Average outstanding per loan", inr(data.loans ? data.port / data.loans : 0)],
    ["PAR 1+ days (portfolio at risk)", par(data.par1)],
    ["PAR 30+ days", par(data.par30)],
    ["PAR 60+ days", par(data.par60)],
    ["PAR 90+ days (non-performing)", par(data.par90)],
    ["Instalments overdue 90 to 179 days", inr(data.od90)],
    ["Instalments overdue 180+ days", inr(data.od180)],
    ["Provision on overdue instalments (50% and 100%)", inr(data.specific)],
    ["Provision at 1% of portfolio", inr(data.general)],
    ["Provision required (the higher of the two)", inr(data.required)],
    ["Total disbursed to date", inr(data.disbursed)],
    ["Total collected to date", inr(data.collected)],
  ].map(([item, value]) => ({ item, value }));
  return (
    <>
      <PageHeader title="Regulatory returns" description="Portfolio quality and provisioning summary as of the business date, ready to export for the return you file." />
      <Stats>
        <StatCard label="Portfolio" value={inr(data.port)} />
        <StatCard label="PAR 90+" value={`${pct(data.par90, data.port).toFixed(2)}%`} />
        <StatCard label="Provision required" value={inr(data.required)} />
        <StatCard label="Borrowers" value={data.borrowers} />
      </Stats>
      <Rpt>
        <DataTable name="regulatory-returns" rows={rows} getRowId={(r) => r.item} columns={[{ id: "i", header: "Item", accessor: (r) => r.item }, { id: "v", header: "Value", align: "right", accessor: (r) => r.value }]} />
        <p className="mt-3 text-xs text-muted-foreground">Provisioning follows the common microfinance norm: the higher of 1% of the outstanding portfolio, or 50% of instalments overdue 90 to 179 days plus 100% of those overdue 180 days or more. Confirm the rules that apply to your registration with your compliance officer before filing.</p>
      </Rpt>
    </>
  );
}
