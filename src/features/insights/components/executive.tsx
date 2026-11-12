"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { useData } from "@/lib/store";
import { cashTotals, sumPay } from "@/lib/selectors";
import { instDone, instOwed, loanStats } from "@/lib/engine";
import { addDays, cn, inr, inr2, MONTHS } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, KV, SectionLabel } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader, Progress } from "@/components/ui/page";
import { activeWithStats, sumBy } from "../lib/calc";
import { Donut, SegBar } from "./charts";
import { Mini, MiniGrid } from "./mini";

const BUCKETS = [
  { name: "0 day / current", from: 0, to: 0, color: "var(--success)" },
  { name: "1-30 days", from: 1, to: 30, color: "var(--info)" },
  { name: "31-60 days", from: 31, to: 60, color: "var(--warning)" },
  { name: "60+ days / NPA", from: 61, to: 9999, color: "var(--danger)" },
];

export default function ExecutivePage() {
  const db = useData();
  const t = db.businessDate;

  const m = React.useMemo(() => {
    const st = activeWithStats(db);
    const L = st.map((x) => x.l);
    const port = sumBy(st, (x) => x.s.out);
    const buckets = BUCKETS.map((b) => {
      const r = st.filter((x) => x.s.odDays >= b.from && x.s.odDays <= b.to);
      return { ...b, amt: sumBy(r, (x) => x.s.out), cnt: r.length };
    });
    const groupOut = sumBy(st.filter((x) => x.l.groupId), (x) => x.s.out);
    const groupPct = port ? Math.round((groupOut / port) * 100) : 0;
    const demand = sumBy(db.loans.filter((l) => l.status === "Active"), (l) => sumBy(l.schedule.filter((s) => s.due === t), (s) => s.total));
    const todayPay = sumPay(db, t, t);
    const atRisk = st.filter((x) => x.s.odDays > 30);
    const atRiskAmt = sumBy(atRisk, (x) => x.s.out);
    const par30 = port ? Math.round((atRiskAmt / port) * 1000) / 10 : 0;
    const upcoming = (days: number) => sumBy(L, (l) => sumBy(l.schedule.filter((s) => !instDone(s) && s.due > t && s.due <= addDays(t, days)), instOwed));
    const overdueLoans = st.filter((x) => x.s.overdue);
    const cash = cashTotals(db);
    const eff = demand ? Math.round((todayPay / demand) * 100) : 100;
    const monthStart = t.slice(0, 8) + "01";
    const newCust = db.members.filter((x) => x.createdAt >= monthStart).length;
    return {
      st, port, buckets, groupPct, demand, todayPay, atRisk, atRiskAmt, par30, eff, cash, newCust, overdueLoans,
      next7: upcoming(7),
      next30: upcoming(30),
      avgTicket: L.length ? Math.round(sumBy(L, (l) => l.amount) / L.length) : 0,
      disbM: sumBy(db.loans.filter((l) => l.status !== "Voided" && l.disbDate >= monthStart), (l) => l.amount),
      colM: sumPay(db, monthStart, t),
      branches: db.branches.map((b) => {
        const bl = db.loans.filter((l) => l.branchId === b.id && l.status === "Active");
        return { id: b.id, name: b.name, type: b.type, act: bl.length, port: sumBy(bl, (l) => loanStats(db, l).out), od: sumBy(bl, (l) => loanStats(db, l).overdue) };
      }),
    };
  }, [db, t]);

  const alerts: { tone: "danger" | "warning"; title: string; text: string; href: string }[] = [];
  if (m.overdueLoans.length) alerts.push({ tone: "danger", title: `${m.overdueLoans.length} loans overdue`, text: `Total exposure ${inr(sumBy(m.overdueLoans, (x) => x.s.overdue))}`, href: "/report/pending" });
  if (m.cash.cash < 200000) alerts.push({ tone: "warning", title: "Cash-in-hand low", text: `Currently ${inr2(m.cash.cash)}. Recommend topping up float`, href: "/cashbook" });
  if (m.eff < 80) alerts.push({ tone: "warning", title: "Collection efficiency below 80%", text: `Collected ${m.eff}% of demand vs 90% target`, href: "/collection" });

  const g = db.goals;
  const goals: { name: string; cur: number; tgt: number; fmt: (n: number) => string }[] = [
    { name: "Disbursement", cur: m.disbM, tgt: g.disbursement, fmt: inr },
    { name: "Collection", cur: m.colM, tgt: g.collection, fmt: inr },
    { name: "New customers", cur: m.newCust, tgt: g.newCustomers, fmt: String },
    { name: "NPA reduction", cur: Math.max(0, 100 - m.par30 * 5), tgt: 100, fmt: (n) => `${n}%` },
  ];
  const customers = db.members.length;
  const activeCust = db.members.filter((x) => x.active).length;

  return (
    <>
      <PageHeader title="Executive dashboard" description="Portfolio health, collections, forecast and goals across the organisation." />

      <Card className="mb-4">
        <CardHeader title="Loan portfolio health" description="Aging buckets by outstanding principal" />
        <CardContent>
          <div className="flex flex-wrap gap-x-10 gap-y-6">
            <div className="min-w-[min(280px,100%)] flex-1">
              <p className="tabular text-[28px] font-semibold tracking-tight">
                {inr(m.port)} <span className="text-[13px] font-normal text-muted-foreground">Total · {m.st.length} loans</span>
              </p>
              <div className="my-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                {m.buckets.map((b) => (
                  <div key={b.name} className="border-l-[3px] pl-3" style={{ borderColor: b.color }}>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{b.name}</p>
                    <p className="tabular text-base font-semibold">{inr(b.amt)}</p>
                    <p className="text-xs text-muted-foreground">
                      {b.cnt} loans · {m.port ? Math.round((b.amt / m.port) * 100) : 0}%
                    </p>
                  </div>
                ))}
              </div>
              <SegBar height={10} parts={m.buckets.map((b) => ({ value: b.amt, color: b.color, label: `${b.name}: ${inr(b.amt)}` }))} />
            </div>
            <div className="min-w-[min(220px,100%)]">
              <SectionLabel>By product</SectionLabel>
              <div className="mt-3 flex items-center gap-4">
                <Donut pct={m.groupPct} first="var(--primary)" second="var(--success)" center={m.st.length} />
                <div className="space-y-1 text-[13px]">
                  <p><span className="mr-1.5 inline-block size-2.5 rounded-sm bg-primary" />MFI · Group <b className="tabular">{m.groupPct}%</b></p>
                  <p><span className="mr-1.5 inline-block size-2.5 rounded-sm bg-success" />MFI · Individual <b className="tabular">{100 - m.groupPct}%</b></p>
                  <p className="pt-1 text-xs text-muted-foreground">Avg ticket {inr(m.avgTicket)}</p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="mb-4 grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader title="Collection and repayment" description="Today" />
          <CardContent>
            <MiniGrid cols={4}>
              <Mini label="Demand" value={inr(m.demand)} />
              <Mini label="Collected" value={inr(m.todayPay)} sub={`${m.eff}% paid`} tone="success" />
              <Mini label="Pending" value={inr(Math.max(0, m.demand - m.todayPay))} />
              <Mini label="Bounced" value="₹0" tone="danger" />
            </MiniGrid>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="MFI position" description="Groups and portfolio at risk" />
          <CardContent>
            <MiniGrid cols={2}>
              <Mini label="Active groups" value={db.groups.filter((x) => x.status === "Active").length} />
              <Mini label="PAR > 30 days" value={`${m.par30}%`} sub={`${inr(m.atRiskAmt)} at risk`} tone={m.par30 > 5 ? "warning" : "default"} />
            </MiniGrid>
          </CardContent>
        </Card>
      </div>

      <div className="mb-4 grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader title="Customer insights" />
          <CardContent>
            <MiniGrid cols={2}>
              <Mini label="Total customers" value={customers} sub={`+${m.newCust} this month`} />
              <Mini label="Active" value={activeCust} sub={`${customers ? Math.round((activeCust / customers) * 100) : 0}% of total`} />
            </MiniGrid>
            <div className="mt-3 divide-y divide-border/70">
              <KV label="High-value (above ₹50K)">{db.loans.filter((l) => l.amount > 50000).length}</KV>
              <KV label="Mid-value (₹20-50K)">{db.loans.filter((l) => l.amount >= 20000 && l.amount <= 50000).length}</KV>
              <KV label="Small ticket (below ₹20K)">{db.loans.filter((l) => l.amount < 20000).length}</KV>
            </div>
            {m.atRisk.length > 0 && (
              <div className="mt-3 rounded-lg border border-danger/25 bg-danger-soft p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-danger">
                  <AlertTriangle className="size-4" /> At-risk customers · {m.atRisk.length}
                </p>
                <p className="text-xs text-muted-foreground">Loans with 30+ days overdue. Estimated exposure {inr(m.atRiskAmt)}</p>
                <Link href="/report/npa" className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
                  View list and assign collection <ArrowRight className="size-3.5" />
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Smart insights · forecast" actions={<Badge tone="primary">Beta</Badge>} />
          <CardContent>
            <MiniGrid cols={3}>
              <Mini label="Next 7 days" value={inr(m.next7)} sub="expected collection" />
              <Mini label="Next 30 days" value={inr(m.next30)} sub="cash flow forecast" />
              <Mini label="Predicted defaults" value={m.atRisk.length} sub={`${inr(m.atRiskAmt)} exposure`} tone="danger" />
            </MiniGrid>
            <SectionLabel className="mb-2 mt-4">Suggested actions</SectionLabel>
            <div className="space-y-2">
              {[
                { t: "Call high-risk customers", d: `30+ days overdue · ${inr(m.atRiskAmt)} exposure could be saved`, href: "/report/npa" },
                { t: "Boost collection efficiency to 90%", d: "Drill into agent performance to find under-performing routes", href: "/report/agent" },
                { t: "Capacity to disburse", d: `Cash available ${inr(m.cash.total)}. Push origination in low-NPA branches`, href: "/loans/new" },
              ].map((a) => (
                <Link key={a.t} href={a.href} className="block rounded-lg bg-primary-soft px-3 py-2.5 transition-colors hover:bg-primary-soft/70">
                  <p className="text-sm font-semibold">{a.t}</p>
                  <p className="text-xs text-muted-foreground">{a.d}</p>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr_1fr] [&>*]:min-w-0">
        <Card>
          <CardHeader title="Alerts" />
          <CardContent className="space-y-2">
            {alerts.length === 0 ? (
              <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <CheckCircle2 className="size-4 text-success" /> All clear
              </p>
            ) : (
              alerts.map((a) => (
                <Link key={a.title} href={a.href} className={cn("block rounded-lg border px-3 py-2.5", a.tone === "danger" ? "border-danger/25 bg-danger-soft" : "border-warning/30 bg-warning-soft")}>
                  <p className="text-sm font-semibold">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{a.text}</p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Branch performance" />
          <CardContent>
            <DataTable
              name="branch-performance"
              searchable={false}
              pageSize={10}
              rows={m.branches}
              getRowId={(r) => r.id}
              columns={[
                { id: "name", header: "Branch", accessor: (r) => r.name, cell: (r) => (<div><p>{r.name}</p><p className="text-xs text-muted-foreground">{r.type}</p></div>) },
                { id: "act", header: "Active", accessor: (r) => r.act, align: "right" },
                { id: "port", header: "Portfolio", accessor: (r) => r.port, cell: (r) => inr(r.port), align: "right" },
                { id: "od", header: "Overdue", accessor: (r) => r.od, cell: (r) => inr(r.od), align: "right" },
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title={`${MONTHS[+t.slice(5, 7) - 1]} goals`} actions={<Link href="/settings" className="text-[13px] font-medium text-primary hover:underline">Edit goals</Link>} />
          <CardContent className="space-y-4">
            {goals.map((x) => {
              const p = x.tgt ? Math.min(100, Math.round((x.cur / x.tgt) * 100)) : 0;
              return (
                <div key={x.name}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span>{x.name}</span>
                    <b className="tabular">{p}%</b>
                  </div>
                  <Progress value={p} tone={p >= 100 ? "success" : "warning"} />
                  <p className="tabular mt-1 text-xs text-muted-foreground">
                    {x.fmt(x.cur)} / {x.fmt(x.tgt)}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
