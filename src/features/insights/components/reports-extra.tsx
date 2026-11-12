"use client";

import * as React from "react";
import Link from "next/link";
import { useData } from "@/lib/store";
import { activeLoans, branchName, loanStats, memberName, staffName } from "@/lib/engine";
import { inBranch } from "@/lib/selectors";
import { dshort, inr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader, StatCard } from "@/components/ui/page";
import { cgtSessions, cgtStatusOf, averageScore } from "@/features/people/lib/cgt";
import { sumBy } from "../lib/calc";
import { BranchField, useNavState } from "./filters";

const Stats = ({ children }: { children: React.ReactNode }) => <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{children}</div>;
const Rpt = ({ children }: { children: React.ReactNode }) => <Card><CardContent className="pt-4">{children}</CardContent></Card>;
const pct = (n: number, d: number) => (d > 0 ? (n / d) * 100 : 0);

/* ------------------------------------------------------------------ loan outstanding */
export function LoanOutstandingReport() {
  const db = useData();
  const [f, setF] = useNavState("ins.outstanding", { br: "" });
  const rows = React.useMemo(
    () => activeLoans(db).filter((l) => inBranch(l, f.br || undefined)).map((l) => ({ l, s: loanStats(db, l) })),
    [db, f],
  );
  const out = sumBy(rows, (r) => r.s.out);
  const outInt = sumBy(rows, (r) => r.s.outInt);
  const od = sumBy(rows, (r) => r.s.overdue);
  return (
    <>
      <PageHeader title="Loan outstanding" description="Principal and interest still to come in on every active loan, as of the business date." />
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <div className="w-52"><BranchField value={f.br} onChange={(v) => setF({ br: v })} placeholder="All" /></div>
        </CardContent>
      </Card>
      <Stats>
        <StatCard label="Active loans" value={rows.length} />
        <StatCard label="Principal outstanding" value={inr(out)} />
        <StatCard label="Interest outstanding" value={inr(outInt)} />
        <StatCard label="Overdue" value={inr(od)} />
      </Stats>
      <Rpt>
        <DataTable
          name="loan-outstanding"
          rows={rows}
          getRowId={(r) => r.l.id}
          columns={[
            { id: "no", header: "Loan", accessor: (r) => r.l.no, cell: (r) => <Link href={`/loans/${r.l.id}`} className="text-primary hover:underline">{r.l.no}</Link> },
            { id: "m", header: "Member", accessor: (r) => memberName(db, r.l.memberId) },
            { id: "b", header: "Branch", accessor: (r) => branchName(db, r.l.branchId) },
            { id: "d", header: "Disbursed", accessor: (r) => r.l.disbDate, cell: (r) => dshort(r.l.disbDate), exportValue: (r) => dshort(r.l.disbDate) },
            { id: "a", header: "Loan amount", align: "right", accessor: (r) => r.l.amount, cell: (r) => inr(r.l.amount) },
            { id: "pp", header: "Principal paid", align: "right", accessor: (r) => r.l.amount - r.s.out, cell: (r) => inr(r.l.amount - r.s.out) },
            { id: "op", header: "Principal outstanding", align: "right", accessor: (r) => r.s.out, cell: (r) => inr(r.s.out) },
            { id: "oi", header: "Interest outstanding", align: "right", accessor: (r) => r.s.outInt, cell: (r) => inr(r.s.outInt) },
            { id: "od", header: "Overdue", align: "right", accessor: (r) => r.s.overdue, cell: (r) => (r.s.overdue ? <span className="text-danger">{inr(r.s.overdue)}</span> : inr(0)), exportValue: (r) => inr(r.s.overdue) },
            { id: "dpd", header: "DPD", align: "right", accessor: (r) => r.s.odDays },
          ]}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ group performance */
export function GroupPerformanceReport() {
  const db = useData();
  const [f, setF] = useNavState("ins.groupPerf", { br: "" });
  const rows = React.useMemo(
    () =>
      db.groups
        .filter((g) => inBranch(g, f.br || undefined))
        .map((g) => {
          const L = db.loans.filter((l) => l.groupId === g.id && l.status !== "Voided");
          const A = L.filter((l) => l.status === "Active");
          const port = sumBy(A, (l) => loanStats(db, l).out);
          const od = sumBy(A, (l) => loanStats(db, l).overdue);
          const col = sumBy(db.payments.filter((p) => L.some((l) => l.id === p.loanId)), (p) => p.total);
          return { g, members: g.memberIds.length, act: A.length, port, od, col, par: pct(od, port), rec: pct(col, col + od) };
        }),
    [db, f],
  );
  return (
    <>
      <PageHeader title="Group performance" description="Portfolio, overdue and recovery for every group." />
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <div className="w-52"><BranchField value={f.br} onChange={(v) => setF({ br: v })} placeholder="All" /></div>
        </CardContent>
      </Card>
      <Stats>
        <StatCard label="Groups" value={rows.length} />
        <StatCard label="Portfolio" value={inr(sumBy(rows, (r) => r.port))} />
        <StatCard label="Overdue" value={inr(sumBy(rows, (r) => r.od))} />
        <StatCard label="Collected" value={inr(sumBy(rows, (r) => r.col))} />
      </Stats>
      <Rpt>
        <DataTable
          name="group-performance"
          rows={rows}
          getRowId={(r) => r.g.id}
          columns={[
            { id: "g", header: "Group", accessor: (r) => r.g.name, cell: (r) => <Link href={`/groups/${r.g.id}`} className="text-primary hover:underline">{r.g.name}</Link> },
            { id: "c", header: "Code", accessor: (r) => r.g.code },
            { id: "a", header: "Agent", accessor: (r) => staffName(db, r.g.agentId) },
            { id: "m", header: "Members", align: "right", accessor: (r) => r.members },
            { id: "l", header: "Active loans", align: "right", accessor: (r) => r.act },
            { id: "p", header: "Portfolio", align: "right", accessor: (r) => r.port, cell: (r) => inr(r.port) },
            { id: "o", header: "Overdue", align: "right", accessor: (r) => r.od, cell: (r) => (r.od ? <span className="text-danger">{inr(r.od)}</span> : inr(0)), exportValue: (r) => inr(r.od) },
            { id: "col", header: "Collected", align: "right", accessor: (r) => r.col, cell: (r) => inr(r.col) },
            { id: "par", header: "PAR %", align: "right", accessor: (r) => +r.par.toFixed(1), cell: (r) => `${r.par.toFixed(1)}%`, exportValue: (r) => `${r.par.toFixed(1)}%` },
            { id: "rec", header: "Recovery %", align: "right", accessor: (r) => +r.rec.toFixed(1), cell: (r) => `${r.rec.toFixed(1)}%`, exportValue: (r) => `${r.rec.toFixed(1)}%` },
          ]}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ CGT / GRT compliance */
export function CgtComplianceReport() {
  const db = useData();
  const [f, setF] = useNavState("ins.cgt", { br: "" });
  const rows = React.useMemo(
    () =>
      db.groups
        .filter((g) => inBranch(g, f.br || undefined))
        .map((g) => {
          const sess = cgtSessions(db).filter((s) => s.groupId === g.id).sort((a, b) => b.date.localeCompare(a.date));
          const last = sess[0];
          const loans = db.loans.filter((l) => l.groupId === g.id && l.status !== "Voided").length;
          const st = cgtStatusOf(db, g);
          // a group that has loans but never cleared GRT is a compliance gap
          return { g, st, sessions: sess.length, last, score: last ? averageScore(last) : null, loans, gap: loans > 0 && !g.cgtDone };
        }),
    [db, f],
  );
  const cleared = rows.filter((r) => r.g.cgtDone).length;
  return (
    <>
      <PageHeader title="CGT / GRT compliance" description="Which groups have passed training and recognition, and which lent before clearing it." />
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <div className="w-52"><BranchField value={f.br} onChange={(v) => setF({ br: v })} placeholder="All" /></div>
        </CardContent>
      </Card>
      <Stats>
        <StatCard label="Groups" value={rows.length} />
        <StatCard label="Cleared GRT" value={cleared} />
        <StatCard label="Not cleared" value={rows.length - cleared} />
        <StatCard label="Lent before clearing" value={rows.filter((r) => r.gap).length} />
      </Stats>
      <Rpt>
        <DataTable
          name="cgt-grt-compliance"
          rows={rows}
          getRowId={(r) => r.g.id}
          columns={[
            { id: "g", header: "Group", accessor: (r) => r.g.name, cell: (r) => <Link href={`/groups/${r.g.id}`} className="text-primary hover:underline">{r.g.name}</Link> },
            { id: "b", header: "Branch", accessor: (r) => branchName(db, r.g.branchId) },
            { id: "s", header: "Status", accessor: (r) => r.st.label, cell: (r) => <Badge tone={r.st.tone}>{r.st.label}</Badge>, exportValue: (r) => r.st.label },
            { id: "n", header: "Sessions", align: "right", accessor: (r) => r.sessions },
            { id: "ld", header: "Last session", accessor: (r) => r.last?.date ?? "", cell: (r) => (r.last ? dshort(r.last.date) : "–"), exportValue: (r) => (r.last ? dshort(r.last.date) : "") },
            { id: "sc", header: "Avg score", align: "right", accessor: (r) => r.score ?? -1, cell: (r) => (r.score ?? "–"), exportValue: (r) => String(r.score ?? "") },
            { id: "lo", header: "Loans", align: "right", accessor: (r) => r.loans },
            { id: "gap", header: "Compliance", accessor: (r) => (r.gap ? "Gap" : "OK"), cell: (r) => (r.gap ? <Badge tone="danger">Lent before GRT</Badge> : <Badge tone="success">OK</Badge>), exportValue: (r) => (r.gap ? "Lent before GRT" : "OK") },
          ]}
        />
      </Rpt>
    </>
  );
}
