"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Printer, RotateCcw } from "lucide-react";
import { useData } from "@/lib/store";
import { branchName, groupName, memberName, staffName } from "@/lib/engine";
import { dshow, inr, inr2 } from "@/lib/utils";
import { escapeHtml as esc, printDocument } from "@/lib/print";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader, StatCard } from "@/components/ui/page";
import { dailyData, dailyTotals, sumBy, type DailyRow } from "../lib/calc";
import { BranchField, DateField, useNavState } from "./filters";

interface Breakdown {
  key: string;
  br: string;
  st: string;
  groups: Set<string>;
  mem: Set<string>;
  dem: number;
  reg: number;
  arr: number;
  adv: number;
  clo: number;
}

export function DailySummaryPage() {
  const db = useData();
  const t = db.businessDate;
  const [f, setF, reset] = useNavState("ins.daily", { date: t, br: "" });
  const date = f.date || t;
  const rows = React.useMemo(() => dailyData(db, date, f.br || undefined), [db, date, f.br]);
  const T = dailyTotals(rows);

  const brk = React.useMemo(() => {
    const bs: Record<string, Breakdown> = {};
    rows.forEach((r) => {
      const k = `${r.l.branchId}|${r.l.agentId || ""}`;
      const b = (bs[k] ??= { key: k, br: r.l.branchId, st: r.l.agentId, groups: new Set(), mem: new Set(), dem: 0, reg: 0, arr: 0, adv: 0, clo: 0 });
      if (r.l.groupId) b.groups.add(r.l.groupId);
      b.mem.add(r.l.memberId);
      b.dem += r.dP + r.dI;
      b.reg += r.reg;
      b.arr += r.arr;
      b.adv += r.adv;
      b.clo += r.clo;
    });
    return Object.values(bs);
  }, [rows]);

  const printGroups = () => {
    const gs: Record<string, DailyRow[]> = {};
    rows.forEach((r) => (gs[r.l.groupId || ""] ??= []).push(r));
    const body = rows.length
      ? Object.entries(gs)
          .map(
            ([k, rs]) =>
              `<h4>${k ? esc(groupName(db, k)) : "Individual loans"}</h4><table><tr><th>Member</th><th>Loan</th><th class="r">Demand</th><th class="r">Collected</th></tr>${rs
                .map((r) => `<tr><td>${esc(memberName(db, r.l.memberId))}</td><td>${esc(r.l.no)}</td><td class="r">${inr2(r.dP + r.dI)}</td><td class="r">${inr2(r.reg + r.arr + r.adv + r.clo)}</td></tr>`)
                .join("")}</table>`,
          )
          .join("")
      : "<p>No posted collections for this day — nothing has been collected, or all active loans are not yet due.</p>";
    printDocument(db, `DAILY GROUP COLLECTION RECEIPT — ${dshow(date)}`, body);
  };


  return (
    <>
      <PageHeader
        title="Daily collection summary"
        description={`Branch- and staff-level performance for ${dshow(date)} · ${T.dem ? ((T.reg / T.dem) * 100).toFixed(1) : "0.0"}% collection rate`}
        actions={
          <Button onClick={printGroups}>
            <Printer /> Print group receipt
          </Button>
        }
      />

      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <DateField label="Collection date" value={date} onChange={(v) => v && setF({ date: v })} />
          <BranchField value={f.br} onChange={(v) => setF({ br: v })} />
          <Button variant="outline" onClick={() => reset()}>
            <RotateCcw /> Reset
          </Button>
        </CardContent>
      </Card>

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Kpi label="Regular demand" value={T.dem} sub={`Principal ${inr(T.dP)} · Interest ${inr(T.dI)}`} color="var(--warning)" />
        <Kpi label="Regular collection" value={T.reg} sub="Paid on the due date" color="var(--success)" />
        <Kpi label="Arrear collection" value={T.arr} sub="Paid for earlier overdue EMIs" color="var(--danger)" />
        <Kpi label="Advance collection" value={T.adv} sub="Paid ahead of due date" color="var(--info)" />
        <Kpi label="Loan closed" value={T.clo} sub="Foreclosure / full closure" color="color-mix(in srgb, var(--info) 60%, black)" />
        <Kpi label="Total collection" value={T.total} sub="Regular + Arrear + Advance + Closed" color="var(--primary)" />
      </div>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Pending" value={T.pending} sub="Regular demand − regular collection" color="var(--danger)" />
      </div>

      <Card className="mb-4 border-success/25 bg-success-soft">
        <CardContent className="space-y-1 pt-4 font-mono text-xs leading-5">
          <Check ok={near(Math.max(0, T.dem - T.reg), T.pending)}>
            Regular Demand {inr2(T.dem)} − Regular Collection {inr2(T.reg)} = Pending {inr2(T.pending)}
          </Check>
          <Check ok={near(T.reg + T.arr + T.adv + T.clo, T.total)}>
            Regular {inr2(T.reg)} + Arrear {inr2(T.arr)} + Advance {inr2(T.adv)} + Closed {inr2(T.clo)} = Total collection {inr2(T.total)}
          </Check>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Branch / staff breakdown" description={`${brk.length} ${brk.length === 1 ? "row" : "rows"}`} />
        <CardContent>
          <DataTable
            name="daily-breakdown"
            rows={brk}
            getRowId={(r) => r.key}
            empty={<EmptyState title="No collections or demand on this day" description="Pick another date, or clear the branch filter." />}
            columns={[
              { id: "br", header: "Branch", accessor: (r) => branchName(db, r.br) },
              { id: "st", header: "Staff", accessor: (r) => staffName(db, r.st) },
              { id: "prod", header: "Product", cell: () => <Badge tone="info">MFI</Badge>, exportValue: () => "MFI" },
              { id: "gm", header: "Groups / members", accessor: (r) => r.mem.size, exportValue: (r) => `${r.groups.size} grp · ${r.mem.size} mem`, cell: (r) => `${r.groups.size} grp · ${r.mem.size} mem` },
              { id: "dem", header: "Regular demand", align: "right", accessor: (r) => r.dem, cell: (r) => inr(r.dem) },
              { id: "reg", header: "Regular collection", align: "right", accessor: (r) => r.reg, cell: (r) => inr(r.reg) },
              { id: "pen", header: "Pending", align: "right", accessor: (r) => Math.max(0, r.dem - r.reg), cell: (r) => <span className="text-danger">{inr(Math.max(0, r.dem - r.reg))}</span> },
              { id: "arr", header: "Arrear", align: "right", accessor: (r) => r.arr, cell: (r) => inr(r.arr) },
              { id: "adv", header: "Advance", align: "right", accessor: (r) => r.adv, cell: (r) => inr(r.adv) },
              { id: "clo", header: "Closed", align: "right", accessor: (r) => r.clo, cell: (r) => inr(r.clo) },
              {
                id: "go",
                header: "",
                noExport: true,
                cell: (r) => (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/daily/detail?d=${date}&b=${r.br}&s=${r.st || ""}`}>View</Link>
                  </Button>
                ),
              },
            ]}
            footer={(rs) => ({
              br: "TOTAL",
              dem: inr(sumBy(rs, (r) => r.dem)),
              reg: inr(sumBy(rs, (r) => r.reg)),
              pen: inr(sumBy(rs, (r) => Math.max(0, r.dem - r.reg))),
              arr: inr(sumBy(rs, (r) => r.arr)),
              adv: inr(sumBy(rs, (r) => r.adv)),
              clo: inr(sumBy(rs, (r) => r.clo)),
            })}
          />
        </CardContent>
      </Card>
    </>
  );
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

function Kpi({ label, value, sub, color }: { label: string; value: number; sub: string; color: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]" style={{ borderTop: `3px solid ${color}` }}>
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      <p className="tabular mt-1.5 text-2xl font-semibold tracking-tight">{inr(value)}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <p className={ok ? "text-success" : "text-danger"}>
      <CheckCircle2 className="mr-1.5 inline size-3.5 align-[-2px]" />
      {children}
    </p>
  );
}

export function DailyDetailPage() {
  const db = useData();
  const sp = useSearchParams();
  const d = sp.get("d") || db.businessDate;
  const b = sp.get("b") || "";
  const s = sp.get("s") || "";
  const rows = React.useMemo(() => dailyData(db, d, b || undefined).filter((r) => (r.l.agentId || "") === s), [db, d, b, s]);
  const T = dailyTotals(rows);

  return (
    <>
      <PageHeader
        title="Collection detail"
        description="Loan-by-loan breakdown for the selected branch, staff and product."
        backHref="/daily"
      />
      <Card className="mb-4">
        <CardContent className="flex flex-wrap gap-x-8 gap-y-2 pt-4 text-sm">
          <span className="text-muted-foreground">Date <b className="ml-1 text-foreground">{dshow(d)}</b></span>
          <span className="text-muted-foreground">Branch <b className="ml-1 text-foreground">{branchName(db, b)}</b></span>
          <span className="text-muted-foreground">Staff <b className="ml-1 text-foreground">{staffName(db, s)}</b></span>
          <span className="text-muted-foreground">Product <b className="ml-1 text-foreground">MFI</b></span>
          <span className="text-muted-foreground">Loans touched <b className="ml-1 text-foreground">{rows.length}</b></span>
        </CardContent>
      </Card>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Demand" value={inr(T.dem)} />
        <StatCard label="Regular collection" value={inr(T.reg)} tone="success" />
        <StatCard label="Total collection" value={inr(T.total)} />
        <StatCard label="Pending" value={inr(T.pending)} tone={T.pending ? "danger" : "default"} />
      </div>
      <Card>
        <CardHeader title="Loans" />
        <CardContent>
          <DataTable
            name="collection-detail"
            rows={rows}
            getRowId={(r) => r.l.id}
            columns={[
              { id: "m", header: "Member", accessor: (r) => memberName(db, r.l.memberId), cell: (r) => <Link href={`/members/${r.l.memberId}`} className="font-medium text-primary hover:underline">{memberName(db, r.l.memberId)}</Link> },
              { id: "l", header: "Loan A/C", accessor: (r) => r.l.no, cell: (r) => <Link href={`/loans/${r.l.id}`} className="text-primary hover:underline">{r.l.no}</Link> },
              { id: "c", header: "Center", accessor: (r) => (r.l.groupId ? groupName(db, r.l.groupId) : "—") },
              { id: "emi", header: "EMI", align: "right", accessor: (r) => r.l.emi, cell: (r) => inr(r.l.emi) },
              { id: "dem", header: "Regular demand", align: "right", accessor: (r) => r.dP + r.dI, cell: (r) => inr(r.dP + r.dI) },
              { id: "reg", header: "Regular collection", align: "right", accessor: (r) => r.reg, cell: (r) => inr(r.reg) },
              { id: "pen", header: "Pending", align: "right", accessor: (r) => Math.max(0, r.dP + r.dI - r.reg), cell: (r) => <span className="text-danger">{inr(Math.max(0, r.dP + r.dI - r.reg))}</span> },
              { id: "arr", header: "Arrear", align: "right", accessor: (r) => r.arr, cell: (r) => inr(r.arr) },
              { id: "adv", header: "Advance", align: "right", accessor: (r) => r.adv, cell: (r) => inr(r.adv) },
              { id: "clo", header: "Closed", align: "right", accessor: (r) => r.clo, cell: (r) => inr(r.clo) },
            ]}
          />
        </CardContent>
      </Card>
    </>
  );
}
