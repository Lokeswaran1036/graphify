"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Flame, Search, Star, Target } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { loanStats, memberName, staffName } from "@/lib/engine";
import { cn, dshow, inr, monthLabel, pct } from "@/lib/utils";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/menu";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { PERF_VIEWS, perfRows, saveTargets, targetKey, type PerfRow, type PerfView } from "../lib/performance";

const effTone = (e: number): Tone => (e >= 90 ? "success" : e >= 70 ? "warning" : "danger");

export function StaffPerfPage() {
  const db = useData();
  const today = db.businessDate;
  const monthStart = today.slice(0, 8) + "01";
  const [view, setView] = React.useState<PerfView>("Period");
  const [range, setRange] = React.useState({ from: monthStart, to: today });
  const [branchId, setBranchId] = React.useState("");
  const [staffId, setStaffId] = React.useState("");
  const [targets, setTargets] = React.useState(false);
  const [drill, setDrill] = React.useState<PerfRow | null>(null);

  const daily = view === "Daily";
  const from = daily ? today : range.from;
  const to = daily ? today : range.to;
  const badRange = !from || !to || to < from;
  const all = React.useMemo(() => (badRange ? [] : perfRows(db, { from, to, branchId, staffId })), [db, from, to, branchId, staffId, badRange]);
  const rows = view === "Pending" ? all.filter((r) => r.pend > 0) : all;
  const sum = (k: "demand" | "carry" | "col" | "pend" | "out" | "tgt" | "loans" | "adv") => all.reduce((a, r) => a + r[k], 0);
  const base = sum("demand") + sum("carry");
  const par0 = sum("out") ? (all.reduce((a, r) => a + (r.par0 * r.out) / 100, 0) / sum("out")) * 100 : 0;

  const changeView = (v: PerfView) => {
    setView(v);
    if (v === "Period" && range.from === range.to) setRange({ ...range, from: monthStart });
  };
  const nameList = (list: PerfRow[], empty: string, val: (r: PerfRow) => string) =>
    list.length ? list.map((r) => <div key={r.s.id} className="flex justify-between gap-3 py-1 text-sm"><span>{r.s.name}</span><b className="tabular">{val(r)}</b></div>) : <p className="py-1 text-[13px] text-muted-foreground">{empty}</p>;

  const columns: Column<PerfRow>[] = [
    { id: "staff", header: "Staff", accessor: (r) => r.s.name, cell: (r) => <><div className="font-medium">{r.s.name}</div><div className="text-xs text-muted-foreground">{r.s.designation}</div></> },
    { id: "loans", header: "Loans", align: "center", accessor: (r) => r.loans },
    { id: "demand", header: "Demand", align: "right", accessor: (r) => r.demand, cell: (r) => inr(r.demand) },
    { id: "carry", header: "Carry-fwd", align: "right", accessor: (r) => r.carry, cell: (r) => inr(r.carry) },
    { id: "col", header: "Collection", align: "right", accessor: (r) => r.col, cell: (r) => <span className="text-success">{inr(r.col)}</span> },
    ...(view === "Advance" ? [{ id: "adv", header: "Advance", align: "right" as const, accessor: (r: PerfRow) => r.adv, cell: (r: PerfRow) => inr(r.adv) }] : []),
    { id: "pend", header: "Pending", align: "right", accessor: (r) => r.pend, cell: (r) => <span className="text-danger">{inr(r.pend)}</span> },
    { id: "eff", header: "Eff %", align: "right", accessor: (r) => r.eff, cell: (r) => (r.eff == null ? "—" : <Badge tone={effTone(r.eff)}>{pct(r.eff)}</Badge>), exportValue: (r) => (r.eff == null ? "" : pct(r.eff)) },
    { id: "tgt", header: "Target", align: "right", accessor: (r) => r.tgt, cell: (r) => inr(r.tgt) },
    { id: "achv", header: "Achv %", align: "right", accessor: (r) => r.achv, cell: (r) => (r.achv == null ? "—" : pct(r.achv)), exportValue: (r) => (r.achv == null ? "" : pct(r.achv)) },
    { id: "par0", header: "PAR-0", align: "right", accessor: (r) => r.par0, cell: (r) => pct(r.par0) },
    { id: "par30", header: "PAR-30", align: "right", accessor: (r) => r.par30, cell: (r) => pct(r.par30) },
    { id: "drill", header: "", noExport: true, sortable: false, align: "right", cell: (r) => <Button size="sm" variant="outline" onClick={() => setDrill(r)}><Search /> Drill</Button> },
  ];
  const footer = (rs: PerfRow[]): Record<string, React.ReactNode> => {
    const t = (k: "loans" | "demand" | "carry" | "col" | "adv" | "pend") => rs.reduce((a, r) => a + r[k], 0);
    return { staff: "Total", loans: t("loans"), demand: inr(t("demand")), carry: inr(t("carry")), col: inr(t("col")), adv: inr(t("adv")), pend: inr(t("pend")) };
  };

  const overdue = rows.flatMap((r) => r.active).map((l) => ({ l, s: loanStats(db, l) })).filter((x) => x.s.odDays > 0);
  const overdueCols: Column<(typeof overdue)[number]>[] = [
    { id: "staff", header: "Staff", accessor: (r) => staffName(db, r.l.agentId) },
    { id: "loan", header: "Loan", accessor: (r) => r.l.no, cell: (r) => <Link href={`/loans/${r.l.id}`} className="font-medium text-primary hover:underline">{r.l.no}</Link> },
    { id: "member", header: "Member", accessor: (r) => memberName(db, r.l.memberId) },
    { id: "out", header: "Outstanding", align: "right", accessor: (r) => r.s.out, cell: (r) => inr(r.s.out) },
    { id: "od", header: "Overdue", align: "right", accessor: (r) => r.s.overdue, cell: (r) => <span className="text-danger">{inr(r.s.overdue)}</span> },
    { id: "dpd", header: "DPD", align: "center", accessor: (r) => r.s.odDays },
  ];

  return (
    <>
      <PageHeader
        title="Staff performance"
        description="Target against achievement, demand, collection efficiency and portfolio at risk for each staff member."
        actions={<Button variant="outline" onClick={() => setTargets(true)}><Target /> Set targets</Button>}
      />
      <Card className="mb-4">
        <CardContent className="space-y-4 pt-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="From"><Input type="date" value={from} disabled={daily} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
            <Field label="To"><Input type="date" value={to} disabled={daily} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
            <Field label="Branch"><Select value={branchId} onValueChange={setBranchId} placeholder="All branches" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
            <Field label="Staff"><Select value={staffId} onValueChange={setStaffId} placeholder="All staff" options={db.staff.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} /></Field>
          </div>
          {badRange && <p role="alert" className="text-sm text-danger">End date is before start date</p>}
          <div className="overflow-x-auto"><Segmented value={view} onChange={changeView} options={PERF_VIEWS.map((v) => ({ value: v, label: v }))} /></div>
        </CardContent>
      </Card>

      <Grid cols={6} className="mb-4">
        <StatCard label="Total demand" value={inr(sum("demand"))} sub={`Carry-forward ${inr(sum("carry"))}`} />
        <StatCard label="Total collection" value={inr(sum("col"))} tone="success" sub={`Efficiency ${base ? pct((sum("col") / base) * 100) : "—"}`} />
        <StatCard label="Total pending" value={inr(sum("pend"))} tone={sum("pend") ? "danger" : "default"} />
        <StatCard label="Achievement" value={pct(sum("tgt") ? (sum("col") / sum("tgt")) * 100 : 0)} sub={`Target ${inr(sum("tgt"))}`} />
        <StatCard label="Portfolio outstanding" value={inr(sum("out"))} sub={`Across ${all.length} staff`} />
        <StatCard label="PAR-0" value={pct(par0)} />
      </Grid>

      <Grid cols={3} className="mb-4">
        <Card><CardHeader title={<span className="inline-flex items-center gap-2"><Star className="size-4 text-success" /> Top performers</span>} description="90% efficiency or more" /><CardContent>{nameList(all.filter((r) => r.eff != null && r.eff >= 90), "No data yet", (r) => pct(r.eff ?? 0))}</CardContent></Card>
        <Card><CardHeader title={<span className="inline-flex items-center gap-2"><AlertTriangle className="size-4 text-warning" /> Under performers</span>} description="Below 70% efficiency" /><CardContent>{nameList(all.filter((r) => r.eff != null && r.eff < 70), "No demand data in this period", (r) => pct(r.eff ?? 0))}</CardContent></Card>
        <Card><CardHeader title={<span className="inline-flex items-center gap-2"><Flame className="size-4 text-danger" /> At-risk staff</span>} description="PAR-0 above 5%" /><CardContent>{nameList(all.filter((r) => r.par0 > 5), "No staff at risk", (r) => pct(r.par0))}</CardContent></Card>
      </Grid>

      <Card className={cn(view === "Overdue & PAR" && "mb-4")}>
        <CardHeader title={`${dshow(from)} to ${dshow(to)}`} description={`${rows.length} staff · ${view} view`} />
        <CardContent>
          <DataTable columns={columns} rows={rows} name="staff-performance" searchable={false} getRowId={(r) => r.s.id} footer={footer}
            empty={<EmptyState title="No staff to show" description={badRange ? "Fix the date range." : "No active staff match these filters."} />} />
        </CardContent>
      </Card>
      {view === "Overdue & PAR" && (
        <Card>
          <CardHeader title="Overdue loans by staff" />
          <CardContent>
            <DataTable columns={overdueCols} rows={overdue} name="overdue-by-staff" getRowId={(r) => r.l.id} empty={<EmptyState title="No overdue loans" description="Every active loan is up to date." />} />
          </CardContent>
        </Card>
      )}
      {targets && <TargetsDialog month={to.slice(0, 7)} onClose={() => setTargets(false)} />}
      {drill && <DrillDialog row={drill} onClose={() => setDrill(null)} />}
    </>
  );
}

function TargetsDialog({ month, onClose }: { month: string; onClose: () => void }) {
  const db = useData();
  const staff = db.staff.filter((s) => s.active);
  const [vals, setVals] = React.useState<Record<string, string>>(() => Object.fromEntries(staff.map((s) => [s.id, String(db.targets?.[targetKey(s.id, month)] || 0)])));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (run(() => useDB.getState().update((d) => (saveTargets(d, month, vals), true)), "Targets saved")) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={save} noValidate className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Set collection targets</DialogTitle>
            <DialogDescription>{monthLabel(month)}. Monthly collection target of each staff member.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {staff.length === 0 && <p className="text-sm text-muted-foreground">No active staff.</p>}
            {staff.map((s) => (
              <Field key={s.id} label={s.name}>
                <Input type="number" min="0" value={vals[s.id]} onChange={(e) => setVals({ ...vals, [s.id]: e.target.value })} />
              </Field>
            ))}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save targets</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DrillDialog({ row, onClose }: { row: PerfRow; onClose: () => void }) {
  const db = useData();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{row.s.name} · active loans</DialogTitle>
          <DialogDescription>{row.active.length} active loan(s)</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {row.active.length === 0 ? (
            <EmptyState title="No active loans" />
          ) : (
            <div className="overflow-x-auto">
              <table className="tabular w-full text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-2 font-medium">Loan</th><th className="font-medium">Member</th><th className="text-right font-medium">Outstanding</th><th className="text-right font-medium">Overdue</th><th className="text-right font-medium">DPD</th></tr></thead>
                <tbody>
                  {row.active.map((l) => {
                    const s = loanStats(db, l);
                    return (
                      <tr key={l.id} className="border-t border-border">
                        <td className="py-2"><Link href={`/loans/${l.id}`} className="font-medium text-primary hover:underline">{l.no}</Link></td>
                        <td>{memberName(db, l.memberId)}</td>
                        <td className="text-right">{inr(s.out)}</td>
                        <td className="text-right">{inr(s.overdue)}</td>
                        <td className="text-right">{s.odDays}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DialogBody>
        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
