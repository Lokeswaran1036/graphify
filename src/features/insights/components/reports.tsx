"use client";

import * as React from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { useData } from "@/lib/store";
import { activeLoans, branchName, groupName, instOwed, loanStats, memberName, memberOf, staffName } from "@/lib/engine";
import { inBranch } from "@/lib/selectors";
import { addDays, dshort, dshow, inr } from "@/lib/utils";
import { Badge, StatusBadge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Select } from "@/components/ui/form";
import { PageHeader, StatCard } from "@/components/ui/page";
import { activeWithStats, AGING_BUCKETS, dcbRows, overdueRows, sumBy, type DcbRow, type LoanRisk } from "../lib/calc";
import { BranchField, DateField, useNavState } from "./filters";
import { SegBar } from "./charts";

const Stats = ({ children, cols = 3 }: { children: React.ReactNode; cols?: 3 | 4 }) => (
  <div className={`mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 ${cols === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>{children}</div>
);
const Rpt = ({ children }: { children: React.ReactNode }) => <Card><CardContent className="pt-4">{children}</CardContent></Card>;
const LoanLink = ({ id, no }: { id: string; no: string }) => <Link href={`/loans/${id}`} className="text-primary hover:underline">{no}</Link>;
const DateRangeBad = ({ from, to }: { from: string; to: string }) => (from && to && to < from ? <p role="alert" className="mb-3 text-sm text-danger">End date is before start date.</p> : null);

/* ------------------------------------------------------------------ disbursement register */
export function DisbursementReport() {
  const db = useData();
  const t = db.businessDate;
  const [f, setF] = useNavState("ins.disb", { from: t.slice(0, 8) + "01", to: t, br: "" });
  const rows = React.useMemo(
    () => db.loans.filter((l) => l.disbDate >= f.from && l.disbDate <= f.to && inBranch(l, f.br || undefined)).sort((a, b) => a.disbDate.localeCompare(b.disbDate)),
    [db, f],
  );
  return (
    <>
      <PageHeader title="Disbursement register" description="Loans disbursed in a period." />
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <DateField label="From" value={f.from} onChange={(v) => setF({ from: v })} />
          <DateField label="To" value={f.to} onChange={(v) => setF({ to: v })} />
          <div className="w-52"><BranchField value={f.br} onChange={(v) => setF({ br: v })} placeholder="All" /></div>
        </CardContent>
      </Card>
      <DateRangeBad from={f.from} to={f.to} />
      <Stats>
        <StatCard label="Loans" value={rows.length} />
        <StatCard label="Disbursed (gross)" value={inr(sumBy(rows, (l) => l.amount))} />
        <StatCard label="Net disbursed" value={inr(sumBy(rows, (l) => l.netDisb || 0))} />
      </Stats>
      <Rpt>
        <DataTable
          name="disbursement-register"
          rows={rows}
          getRowId={(r) => r.id}
          columns={[
            { id: "d", header: "Date", accessor: (r) => r.disbDate, cell: (r) => dshort(r.disbDate), exportValue: (r) => dshort(r.disbDate) },
            { id: "l", header: "Loan", accessor: (r) => r.no, cell: (r) => <LoanLink id={r.id} no={r.no} /> },
            { id: "m", header: "Member", accessor: (r) => memberName(db, r.memberId) },
            { id: "b", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
            { id: "a", header: "Agent", accessor: (r) => staffName(db, r.agentId) },
            { id: "amt", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
            { id: "fee", header: "Fees", align: "right", accessor: (r) => r.pf + r.ins + (r.gst || 0), cell: (r) => inr(r.pf + r.ins + (r.gst || 0)) },
            { id: "net", header: "Net", align: "right", accessor: (r) => r.netDisb, cell: (r) => inr(r.netDisb) },
            { id: "s", header: "Status", accessor: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
          ]}
          footer={(rs) => ({ l: "Total", amt: inr(sumBy(rs, (r) => r.amount)), fee: inr(sumBy(rs, (r) => r.pf + r.ins + (r.gst || 0))), net: inr(sumBy(rs, (r) => r.netDisb || 0)) })}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ repayment schedule */
export function ScheduleReport() {
  const db = useData();
  const t = db.businessDate;
  const to = addDays(t, 30);
  const rows = React.useMemo(() => {
    const out: { l: (typeof db.loans)[number]; s: (typeof db.loans)[number]["schedule"][number] }[] = [];
    activeLoans(db).forEach((l) => l.schedule.forEach((s) => { if (instOwed(s) > 0 && s.due <= to) out.push({ l, s }); }));
    return out.sort((a, b) => a.s.due.localeCompare(b.s.due));
  }, [db, to]);
  const status = (due: string) => (due < t ? "Overdue" : due === t ? "Due today" : "Upcoming");
  return (
    <>
      <PageHeader title="Repayment schedule" description={`Instalments falling due up to ${dshow(to)}, including overdue ones.`} />
      <Stats>
        <StatCard label="Instalments" value={rows.length} />
        <StatCard label="Total due" value={inr(sumBy(rows, (r) => instOwed(r.s)))} />
        <StatCard label="Already overdue" value={inr(sumBy(rows.filter((r) => r.s.due < t), (r) => instOwed(r.s)))} tone="danger" />
      </Stats>
      <Rpt>
        <DataTable
          name="repayment-schedule"
          rows={rows}
          getRowId={(r) => `${r.l.id}-${r.s.n}`}
          columns={[
            { id: "d", header: "Due date", accessor: (r) => r.s.due, cell: (r) => dshow(r.s.due), exportValue: (r) => dshow(r.s.due) },
            { id: "l", header: "Loan", accessor: (r) => r.l.no, cell: (r) => <LoanLink id={r.l.id} no={r.l.no} /> },
            { id: "m", header: "Member", accessor: (r) => memberName(db, r.l.memberId) },
            { id: "n", header: "EMI #", accessor: (r) => `${r.s.n}/${r.l.tenure}` },
            { id: "p", header: "Principal", align: "right", accessor: (r) => r.s.principal - r.s.paidP, cell: (r) => inr(r.s.principal - r.s.paidP) },
            { id: "i", header: "Interest", align: "right", accessor: (r) => r.s.interest - r.s.paidI, cell: (r) => inr(r.s.interest - r.s.paidI) },
            { id: "due", header: "Due", align: "right", accessor: (r) => instOwed(r.s), cell: (r) => <b>{inr(instOwed(r.s))}</b> },
            { id: "s", header: "Status", accessor: (r) => status(r.s.due), cell: (r) => <StatusBadge status={status(r.s.due)} /> },
          ]}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ pending / NPA */
function overdueColumns(db: ReturnType<typeof useData>): Column<LoanRisk>[] {
  return [
    { id: "l", header: "Loan", accessor: (r) => r.l.no, cell: (r) => <LoanLink id={r.l.id} no={r.l.no} /> },
    {
      id: "m", header: "Member", accessor: (r) => memberName(db, r.l.memberId),
      cell: (r) => (
        <div>
          <Link href={`/members/${r.l.memberId}`} className="font-medium text-primary hover:underline">{memberName(db, r.l.memberId)}</Link>
          <p className="text-xs text-muted-foreground">{memberOf(db, r.l.memberId)?.mobile}</p>
        </div>
      ),
    },
    { id: "b", header: "Branch", accessor: (r) => branchName(db, r.l.branchId) },
    { id: "a", header: "Agent", accessor: (r) => staffName(db, r.l.agentId) },
    { id: "o", header: "Outstanding", align: "right", accessor: (r) => r.s.out, cell: (r) => inr(r.s.out) },
    { id: "c", header: "Overdue EMIs", align: "center", accessor: (r) => r.s.overdueCnt },
    { id: "od", header: "Overdue amount", align: "right", accessor: (r) => r.s.overdue, cell: (r) => <span className="text-danger">{inr(r.s.overdue)}</span> },
    { id: "dpd", header: "DPD", align: "center", accessor: (r) => r.s.odDays, cell: (r) => <b>{r.s.odDays}</b> },
    {
      id: "bk", header: "Bucket", accessor: (r) => bucketName(r.s.odDays),
      cell: (r) => <Badge tone={r.s.odDays > 60 ? "danger" : r.s.odDays > 30 ? "warning" : "info"}>{bucketName(r.s.odDays)}</Badge>,
    },
    { id: "go", header: "", noExport: true, cell: (r) => <Button asChild size="sm"><Link href={`/loans/${r.l.id}/pay?od=1`}>Collect</Link></Button> },
  ];
}
const bucketName = (d: number) => (d > 60 ? "NPA 60+" : d > 30 ? "31-60" : "1-30");

export function PendingReport() {
  const db = useData();
  const rows = React.useMemo(() => overdueRows(db, 1), [db]);
  return (
    <>
      <PageHeader title="Pending collection" description="Overdue register by loan with days past due." />
      <Stats>
        <StatCard label="Loans overdue" value={rows.length} />
        <StatCard label="Overdue amount" value={inr(sumBy(rows, (r) => r.s.overdue))} tone={rows.length ? "danger" : "default"} />
        <StatCard label="Outstanding at risk" value={inr(sumBy(rows, (r) => r.s.out))} />
      </Stats>
      <Rpt><DataTable name="pending-collection" rows={rows} getRowId={(r) => r.l.id} columns={overdueColumns(db)} empty={<NoneOverdue />} /></Rpt>
    </>
  );
}

const NoneOverdue = () => <p className="px-6 py-12 text-center text-sm text-muted-foreground">No loans match — nothing is overdue.</p>;

export function NpaReport() {
  const db = useData();
  const [f, setF] = useNavState("ins.npa", { min: "30" });
  const min = +f.min || 30;
  const rows = React.useMemo(() => overdueRows(db, min), [db, min]);
  const portfolio = sumBy(activeWithStats(db), (r) => r.s.out);
  const risk = sumBy(rows, (r) => r.s.out);
  return (
    <>
      <PageHeader
        title="NPA / at-risk loans"
        description="Loans past due beyond the chosen number of days."
        actions={
          <Field label="Minimum days past due">
            <Select value={f.min} onValueChange={(v) => setF({ min: v })} options={[1, 30, 60, 90].map((n) => ({ value: String(n), label: `${n} days` }))} aria-label="Minimum days past due" className="w-40" />
          </Field>
        }
      />
      <Stats>
        <StatCard label="Loans" value={rows.length} />
        <StatCard label="Outstanding" value={inr(risk)} tone={rows.length ? "danger" : "default"} />
        <StatCard label="PAR %" value={`${portfolio ? ((risk / portfolio) * 100).toFixed(1) : 0}%`} />
      </Stats>
      <Rpt><DataTable name="npa-report" rows={rows} getRowId={(r) => r.l.id} columns={overdueColumns(db)} empty={<NoneOverdue />} /></Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ KYC */
export function KycReport() {
  const db = useData();
  const rows = db.members.filter((m) => m.kyc !== "Verified" && m.active);
  return (
    <>
      <PageHeader title="KYC pending" description="Active members whose KYC is not verified yet." />
      <Rpt>
        <DataTable
          name="kyc-pending"
          rows={rows}
          getRowId={(r) => r.id}
          columns={[
            { id: "c", header: "Code", accessor: (r) => r.code },
            { id: "n", header: "Name", accessor: (r) => r.name, cell: (r) => <Link href={`/members/${r.id}`} className="font-medium text-primary hover:underline">{r.name}</Link> },
            { id: "mo", header: "Mobile", accessor: (r) => r.mobile },
            { id: "a", header: "Aadhaar", accessor: (r) => r.aadhaar || "Missing", cell: (r) => (r.aadhaar ? r.aadhaar : <span className="text-danger">Missing</span>) },
            { id: "p", header: "PAN", accessor: (r) => r.pan || "Missing", cell: (r) => (r.pan ? r.pan : <span className="text-danger">Missing</span>) },
            { id: "b", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
            { id: "go", header: "", noExport: true, cell: (r) => <Button asChild size="sm" variant="outline"><Link href={`/members/${r.id}/edit`}>Update KYC</Link></Button> },
          ]}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ branch + agent performance */
export function BranchReport() {
  const db = useData();
  const rows = React.useMemo(
    () =>
      db.branches.map((b) => {
        const L = db.loans.filter((l) => l.branchId === b.id && l.status !== "Voided");
        const A = L.filter((l) => l.status === "Active");
        return {
          id: b.id, name: b.name, type: b.type, act: A.length,
          disb: sumBy(L, (l) => l.amount),
          port: sumBy(A, (l) => loanStats(db, l).out),
          od: sumBy(A, (l) => loanStats(db, l).overdue),
          col: sumBy(db.payments.filter((p) => L.some((l) => l.id === p.loanId)), (p) => p.total),
        };
      }),
    [db],
  );
  const parOf = (r: { port: number; od: number }) => (r.port ? (r.od / r.port) * 100 : 0);
  return (
    <>
      <PageHeader title="Branch performance" description="Portfolio, overdue and collections by branch." />
      <Rpt>
        <DataTable
          name="branch-performance"
          rows={rows}
          getRowId={(r) => r.id}
          columns={[
            { id: "n", header: "Branch", accessor: (r) => r.name },
            { id: "t", header: "Type", accessor: (r) => r.type },
            { id: "a", header: "Active loans", align: "right", accessor: (r) => r.act },
            { id: "d", header: "Disbursed (all time)", align: "right", accessor: (r) => r.disb, cell: (r) => inr(r.disb) },
            { id: "p", header: "Portfolio", align: "right", accessor: (r) => r.port, cell: (r) => inr(r.port) },
            { id: "o", header: "Overdue", align: "right", accessor: (r) => r.od, cell: (r) => <span className="text-danger">{inr(r.od)}</span> },
            { id: "c", header: "Collected", align: "right", accessor: (r) => r.col, cell: (r) => inr(r.col) },
            { id: "par", header: "PAR %", align: "right", accessor: (r) => +parOf(r).toFixed(1), cell: (r) => `${r.port ? parOf(r).toFixed(1) : 0}%`, exportValue: (r) => `${r.port ? parOf(r).toFixed(1) : 0}%` },
          ]}
        />
      </Rpt>
    </>
  );
}

export function AgentReport() {
  const db = useData();
  const t = db.businessDate;
  const rows = React.useMemo(
    () =>
      [...db.staff, { id: "", name: "Unassigned" }]
        .map((s) => {
          const L = db.loans.filter((l) => l.agentId === s.id && l.status !== "Voided");
          const A = L.filter((l) => l.status === "Active");
          const due = sumBy(L, (l) => sumBy(l.schedule.filter((x) => x.due <= t), (x) => x.total));
          const col = sumBy(db.payments.filter((p) => L.some((l) => l.id === p.loanId)), (p) => p.total);
          return {
            id: s.id || "_none", name: s.name, n: L.length, disb: sumBy(L, (l) => l.amount),
            port: sumBy(A, (l) => loanStats(db, l).out), od: sumBy(A, (l) => loanStats(db, l).overdue), col,
            eff: due ? Math.min(100, Math.round((col / due) * 100)) : 0,
          };
        })
        .filter((r) => r.n),
    [db, t],
  );
  return (
    <>
      <PageHeader title="Agent performance" description="Loans, portfolio and collection efficiency per field agent." />
      <Rpt>
        <DataTable
          name="agent-performance"
          rows={rows}
          getRowId={(r) => r.id}
          columns={[
            { id: "n", header: "Agent", accessor: (r) => r.name },
            { id: "l", header: "Loans", align: "right", accessor: (r) => r.n },
            { id: "d", header: "Disbursed", align: "right", accessor: (r) => r.disb, cell: (r) => inr(r.disb) },
            { id: "p", header: "Portfolio", align: "right", accessor: (r) => r.port, cell: (r) => inr(r.port) },
            { id: "o", header: "Overdue", align: "right", accessor: (r) => r.od, cell: (r) => <span className="text-danger">{inr(r.od)}</span> },
            { id: "c", header: "Collected", align: "right", accessor: (r) => r.col, cell: (r) => inr(r.col) },
            { id: "e", header: "Efficiency", align: "right", accessor: (r) => r.eff, cell: (r) => `${r.eff}%`, exportValue: (r) => `${r.eff}%` },
          ]}
        />
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ DCB */
const pctTone = (v: number): Tone => (v >= 90 ? "success" : v >= 50 ? "warning" : "danger");
const pctOf = (c: number, d: number) => (d ? (c / d) * 100 : c ? 100 : 0);
const Pct = ({ c, d }: { c: number; d: number }) => <Badge tone={pctTone(pctOf(c, d))}>{pctOf(c, d).toFixed(2)}%</Badge>;

export function DcbReport({ member }: { member: boolean }) {
  const db = useData();
  const t = db.businessDate;
  const [f, setF, reset] = useNavState("ins.dcb", { from: t, to: t, br: "" });
  const bad = !!f.from && !!f.to && f.to < f.from;
  const rows = React.useMemo(() => (bad ? [] : dcbRows(db, f.from, f.to, f.br || undefined)), [db, f, bad]);
  const dem = sumBy(rows, (r) => r.dem), col = sumBy(rows, (r) => r.col);
  const centers = React.useMemo(() => {
    const g = new Map<string, { gid: string; br: string; agent: string; n: number; dem: number; col: number; out: number }>();
    rows.forEach((r) => {
      const k = r.l.groupId || "";
      const x = g.get(k) ?? { gid: k, br: r.l.branchId, agent: r.l.agentId, n: 0, dem: 0, col: 0, out: 0 };
      x.n += r.l.status === "Active" ? 1 : 0;
      x.dem += r.dem;
      x.col += r.col;
      x.out += r.out;
      g.set(k, x);
    });
    return [...g.values()];
  }, [rows]);
  const grpLabel = (gid: string) => (gid ? `${db.groups.find((g) => g.id === gid)?.code ?? ""} · ${groupName(db, gid)}` : "Individual loans");

  const memberCols: Column<DcbRow>[] = [
    {
      id: "m", header: "Member", accessor: (r) => memberName(db, r.l.memberId),
      cell: (r) => (<div><Link href={`/members/${r.l.memberId}`} className="font-medium text-primary hover:underline">{memberName(db, r.l.memberId)}</Link><p className="text-xs text-muted-foreground">{memberOf(db, r.l.memberId)?.code}</p></div>),
    },
    { id: "l", header: "Loan no", accessor: (r) => r.l.no, cell: (r) => <LoanLink id={r.l.id} no={r.l.no} /> },
    { id: "b", header: "Branch", accessor: (r) => branchName(db, r.l.branchId) },
    { id: "c", header: "Center", accessor: (r) => (r.l.groupId ? groupName(db, r.l.groupId) : "—") },
    { id: "mo", header: "Mobile", accessor: (r) => memberOf(db, r.l.memberId)?.mobile ?? "" },
    { id: "emi", header: "EMI amt", align: "right", accessor: (r) => r.l.emi, cell: (r) => inr(r.l.emi) },
    { id: "n", header: "EMIs due", align: "center", accessor: (r) => r.l.schedule.filter((s) => s.due >= f.from && s.due <= f.to).length },
    { id: "dem", header: "Demand", align: "right", accessor: (r) => r.dem, cell: (r) => inr(r.dem) },
    { id: "col", header: "Collection", align: "right", accessor: (r) => r.col, cell: (r) => inr(r.col) },
    { id: "bal", header: "Balance", align: "right", accessor: (r) => r.dem - r.col, cell: (r) => inr(r.dem - r.col) },
    { id: "p", header: "%", accessor: (r) => +pctOf(r.col, r.dem).toFixed(2), cell: (r) => <Pct c={r.col} d={r.dem} /> },
  ];
  type Center = (typeof centers)[number];
  const centerCols: Column<Center>[] = [
    { id: "c", header: "Center / group", accessor: (r) => grpLabel(r.gid) },
    { id: "b", header: "Branch", accessor: (r) => branchName(db, r.br) },
    { id: "a", header: "Agent", accessor: (r) => staffName(db, r.agent) },
    { id: "n", header: "Active loans", align: "center", accessor: (r) => r.n },
    { id: "dem", header: "Demand (₹)", align: "right", accessor: (r) => r.dem, cell: (r) => inr(r.dem) },
    { id: "col", header: "Collection (₹)", align: "right", accessor: (r) => r.col, cell: (r) => inr(r.col) },
    { id: "bal", header: "Balance (₹)", align: "right", accessor: (r) => r.dem - r.col, cell: (r) => inr(r.dem - r.col) },
    { id: "p", header: "Collection %", accessor: (r) => +pctOf(r.col, r.dem).toFixed(2), cell: (r) => <Pct c={r.col} d={r.dem} />, exportValue: (r) => `${pctOf(r.col, r.dem).toFixed(2)}%` },
    { id: "o", header: "Outstanding (₹)", align: "right", accessor: (r) => r.out, cell: (r) => inr(r.out) },
  ];

  return (
    <>
      <PageHeader
        title={`DCB — ${member ? "member-wise" : "center-wise"}`}
        description="Demand, collection and balance for the selected period."
        actions={<Button asChild variant="outline"><Link href={`/report/${member ? "dcb" : "dcb-member"}`}>{member ? "Center-wise" : "Member-wise"}</Link></Button>}
      />
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <DateField label="From" value={f.from} onChange={(v) => setF({ from: v })} />
          <DateField label="To" value={f.to} onChange={(v) => setF({ to: v })} />
          <div className="w-52"><BranchField value={f.br} onChange={(v) => setF({ br: v })} /></div>
          <Button variant="ghost" onClick={() => reset()}><RotateCcw /> Clear</Button>
        </CardContent>
      </Card>
      <DateRangeBad from={f.from} to={f.to} />
      <Stats cols={4}>
        <StatCard label="Total demand" value={inr(dem)} />
        <StatCard label="Total collection" value={inr(col)} tone="success" />
        <StatCard label="Balance" value={inr(dem - col)} tone={dem - col > 0 ? "danger" : "success"} />
        <StatCard label="Outstanding portfolio" value={inr(sumBy(activeWithStats(db).filter((r) => inBranch(r.l, f.br || undefined)), (r) => r.s.out))} />
      </Stats>
      <Rpt>
        {member ? (
          <DataTable name="dcb-member-wise" rows={rows} getRowId={(r) => r.l.id} columns={memberCols} />
        ) : (
          <DataTable
            name="dcb-center-wise"
            rows={centers}
            getRowId={(r) => r.gid || "_ind"}
            columns={centerCols}
            footer={(rs) => ({
              c: "Total",
              dem: inr(sumBy(rs, (r) => r.dem)),
              col: inr(sumBy(rs, (r) => r.col)),
              bal: inr(sumBy(rs, (r) => r.dem - r.col)),
              p: <Pct c={sumBy(rs, (r) => r.col)} d={sumBy(rs, (r) => r.dem)} />,
              o: inr(sumBy(rs, (r) => r.out)),
            })}
          />
        )}
      </Rpt>
    </>
  );
}

/* ------------------------------------------------------------------ PAR + aging */
export function ParReport() {
  const db = useData();
  const L = React.useMemo(() => activeWithStats(db), [db]);
  const port = sumBy(L, (x) => x.s.out);
  const rows = [["PAR > 0 days", 0], ["PAR > 7 days", 7], ["PAR > 30 days", 30], ["PAR > 60 days", 60], ["PAR > 90 days", 90]].map(([n, d]) => {
    const r = L.filter((x) => x.s.odDays > (d as number));
    const o = sumBy(r, (x) => x.s.out);
    return { n: n as string, cnt: r.length, out: o, od: sumBy(r, (x) => x.s.overdue), pct: port ? (o / port) * 100 : 0 };
  });
  return (
    <>
      <PageHeader title="PAR report — portfolio at risk" description={`Portfolio outstanding ${inr(port)} across ${L.length} active loans.`} />
      <Rpt>
        <DataTable
          name="par-report"
          searchable={false}
          rows={rows}
          getRowId={(r) => r.n}
          columns={[
            { id: "n", header: "Measure", accessor: (r) => r.n },
            { id: "c", header: "Loans", align: "center", accessor: (r) => r.cnt },
            { id: "o", header: "Outstanding at risk", align: "right", accessor: (r) => r.out, cell: (r) => inr(r.out) },
            { id: "od", header: "Overdue amount", align: "right", accessor: (r) => r.od, cell: (r) => inr(r.od) },
            { id: "p", header: "PAR %", accessor: (r) => +r.pct.toFixed(2), cell: (r) => <Badge tone={r.pct > 10 ? "danger" : r.pct > 5 ? "warning" : "success"}>{r.pct.toFixed(2)}%</Badge>, exportValue: (r) => `${r.pct.toFixed(2)}%` },
          ]}
        />
      </Rpt>
    </>
  );
}

export function AgingReport() {
  const db = useData();
  const L = React.useMemo(() => activeWithStats(db), [db]);
  const port = sumBy(L, (x) => x.s.out);
  const bucketOf = (x: LoanRisk) => AGING_BUCKETS.find((b) => x.s.odDays >= b.from && x.s.odDays <= b.to)!.name;
  const buckets = AGING_BUCKETS.map((b) => {
    const r = L.filter((x) => x.s.odDays >= b.from && x.s.odDays <= b.to);
    return { ...b, amt: sumBy(r, (x) => x.s.out), cnt: r.length };
  });
  return (
    <>
      <PageHeader title="Aging report" description="Outstanding principal by days past due." />
      <Card className="mb-4">
        <CardHeader title="Outstanding by bucket" description={`${inr(port)} across ${L.length} active loans`} />
        <CardContent className="space-y-4">
          <SegBar height={12} parts={buckets.map((b) => ({ value: b.amt, color: b.color, label: `${b.name}: ${inr(b.amt)}` }))} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {buckets.map((b) => (
              <div key={b.name} className="rounded-xl border border-border bg-card p-3" style={{ borderTop: `3px solid ${b.color}` }}>
                <p className="text-xs text-muted-foreground">{b.name}</p>
                <p className="tabular text-lg font-semibold">{inr(b.amt)}</p>
                <p className="text-xs text-muted-foreground">{b.cnt} loans · {port ? ((b.amt / port) * 100).toFixed(1) : 0}%</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <Rpt>
        <DataTable
          name="aging-report"
          rows={L}
          getRowId={(r) => r.l.id}
          columns={[
            { id: "l", header: "Loan", accessor: (r) => r.l.no, cell: (r) => <LoanLink id={r.l.id} no={r.l.no} /> },
            { id: "m", header: "Member", accessor: (r) => memberName(db, r.l.memberId) },
            { id: "c", header: "Center", accessor: (r) => (r.l.groupId ? groupName(db, r.l.groupId) : "—") },
            { id: "o", header: "Outstanding", align: "right", accessor: (r) => r.s.out, cell: (r) => inr(r.s.out) },
            { id: "od", header: "Overdue", align: "right", accessor: (r) => r.s.overdue, cell: (r) => <span className="text-danger">{inr(r.s.overdue)}</span> },
            { id: "d", header: "DPD", align: "center", accessor: (r) => r.s.odDays },
            { id: "b", header: "Bucket", accessor: bucketOf, cell: (r) => <Badge tone={r.s.odDays > 60 ? "danger" : r.s.odDays > 7 ? "warning" : r.s.odDays ? "info" : "success"}>{bucketOf(r)}</Badge> },
          ]}
        />
      </Rpt>
    </>
  );
}
