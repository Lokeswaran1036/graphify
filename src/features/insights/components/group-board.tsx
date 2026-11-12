"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Layers, Printer, Users } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { groupName, loanStats, memberName, staffName } from "@/lib/engine";
import { printDocument, escapeHtml as esc } from "@/lib/print";
import { cn, dshow, inr, pct } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Grid, PageHeader, Progress, StatCard } from "@/components/ui/page";
import { dailyData, effAgent, sumBy, type DailyRow } from "../lib/calc";
import { AGING } from "../lib/aging-buckets";

type State = "Completed" | "Partial" | "Not started";
interface GroupRow {
  gid: string;
  name: string;
  members: DailyRow[];
  dem: number;
  reg: number;
  state: State;
}

const stateOf = (dem: number, reg: number): State => (reg >= dem ? "Completed" : reg > 0 ? "Partial" : "Not started");
const TONE = { Completed: "success", Partial: "warning", "Not started": "danger" } as const;

/** Day-by-day collection progress per group: who is due today, who has paid, what is still pending. */
export default function GroupBoardPage() {
  const db = useData();
  const today = db.businessDate;
  const [date, setDate] = React.useState(today);
  const [br, setBr] = React.useState("");
  const [st, setSt] = React.useState("");
  const [open, setOpen] = React.useState<Set<string>>(new Set());
  const [buckets, setBuckets] = React.useState(false);

  const rows = React.useMemo(() => dailyData(db, date, br || undefined).filter((r) => !st || effAgent(db, r.l.agentId, date) === st), [db, date, br, st]);
  const due = rows.filter((r) => r.dP + r.dI > 0);

  const groups = React.useMemo<GroupRow[]>(() => {
    const m = new Map<string, DailyRow[]>();
    due.forEach((r) => m.set(r.l.groupId || "", [...(m.get(r.l.groupId || "") ?? []), r]));
    return [...m.entries()]
      .map(([gid, members]) => {
        const dem = sumBy(members, (r) => r.dP + r.dI);
        const reg = sumBy(members, (r) => r.reg);
        return { gid, name: gid ? groupName(db, gid) : "Individual loans", members, dem, reg, state: stateOf(dem, reg) };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [due, db]);

  const demand = sumBy(groups, (g) => g.dem);
  const regular = sumBy(due, (r) => r.reg);
  const count = (s: State) => groups.filter((g) => g.state === s).length;
  const allOpen = groups.length > 0 && groups.every((g) => open.has(g.gid));

  const toggle = (gid: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(gid)) n.delete(gid);
      else n.add(gid);
      return n;
    });

  const print = () => {
    if (!groups.length) return toast.warning("No groups are scheduled on this date");
    const body = groups
      .map(
        (g) =>
          `<h3>${esc(g.name)} — due ${inr(g.dem)}, collected ${inr(g.reg)} (${g.state})</h3><table><tr><th>Member</th><th>Loan</th><th class="r">Due</th><th class="r">Collected</th></tr>${g.members
            .map((r) => `<tr><td>${esc(memberName(db, r.l.memberId))}</td><td>${esc(r.l.no)}</td><td class="r">${inr(r.dP + r.dI)}</td><td class="r">${inr(r.reg)}</td></tr>`)
            .join("")}</table>`,
      )
      .join("");
    printDocument(db, `Daily group collection — ${dshow(date)}`, body);
  };

  return (
    <>
      <PageHeader
        title="Group collection board"
        description={`${dshow(date)} · ${groups.length} group${groups.length === 1 ? "" : "s"} scheduled · ${due.length} member${due.length === 1 ? "" : "s"} with an EMI due`}
        backHref="/collection"
        actions={
          <>
            <Button variant="outline" onClick={() => setOpen(allOpen ? new Set() : new Set(groups.map((g) => g.gid)))}>{allOpen ? <ChevronsDownUp /> : <ChevronsUpDown />} {allOpen ? "Collapse all" : "Expand all groups"}</Button>
            <Button variant="outline" onClick={() => setBuckets(true)}><Layers /> Bucket summary</Button>
            <Button onClick={print}><Printer /> Print day receipt</Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="grid grid-cols-2 gap-3 pt-4 md:grid-cols-3">
          <Field label="Collection date"><Input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
          <Field label="Branch"><Select value={br} onValueChange={setBr} placeholder="All branches" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
          <Field label="Collection staff" className="col-span-2 md:col-span-1"><Select value={st} onValueChange={setSt} placeholder="All staff" options={db.staff.map((s) => ({ value: s.id, label: s.name }))} /></Field>
        </CardContent>
      </Card>

      <Grid cols={4} className="mb-3">
        <StatCard label="Groups scheduled" value={groups.length} icon={Users} />
        <StatCard label="Completed" value={count("Completed")} tone="success" sub="Every member settled" />
        <StatCard label="Partially collected" value={count("Partial")} tone="warning" sub="Some members still short" />
        <StatCard label="Not started" value={count("Not started")} tone="danger" sub={inr(sumBy(groups.filter((g) => g.state === "Not started"), (g) => g.dem)) + " to be visited"} />
      </Grid>
      <Grid cols={4} className="mb-5">
        <StatCard label="Today's demand" value={inr(demand)} sub={`EMIs falling due on ${dshow(date)}`} />
        <StatCard label="Collected against demand" value={inr(regular)} tone="success" sub={`${due.filter((r) => r.reg >= r.dP + r.dI).length} of ${due.length} members paid in full`} />
        <StatCard label="Balance pending" value={inr(Math.max(0, demand - regular))} tone={demand > regular ? "danger" : "default"} sub={`Across ${groups.filter((g) => g.reg < g.dem).length} groups`} />
        <StatCard label="Collection %" value={pct(demand ? (regular / demand) * 100 : 0)} sub="Regular collection only (excludes arrears and advance)" />
      </Grid>

      {groups.length === 0 ? (
        <Card><EmptyState icon={Users} title="No groups have an EMI due on this date" description="Pick another date, or clear the branch and staff filters." /></Card>
      ) : (
        <div className="space-y-2.5">
          {groups.map((g) => {
            const isOpen = open.has(g.gid);
            return (
              <section key={g.gid || "_ind"} className="overflow-hidden rounded-2xl border border-border bg-card">
                <button type="button" onClick={() => toggle(g.gid)} aria-expanded={isOpen} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-muted/40">
                  {isOpen ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{g.name}</span>
                    <span className="block text-xs text-muted-foreground">{g.members.length} member{g.members.length === 1 ? "" : "s"} · {staffName(db, effAgent(db, g.members[0].l.agentId, date))}</span>
                  </span>
                  <span className="text-right text-xs"><span className="block text-muted-foreground">Collected / due</span><span className="tabular text-[13px] font-semibold">{inr(g.reg)} / {inr(g.dem)}</span></span>
                  <Badge tone={TONE[g.state]}>{g.state}</Badge>
                  <span className="w-full sm:w-40"><Progress value={g.dem ? (g.reg / g.dem) * 100 : 0} tone={g.state === "Completed" ? "success" : g.state === "Partial" ? "warning" : "danger"} /></span>
                </button>
                {isOpen && (
                  <div className="overflow-x-auto border-t border-border">
                    <table className="tabular w-full min-w-[460px] text-sm">
                      <thead><tr className="bg-muted/50 text-left text-xs text-muted-foreground"><th className="px-4 py-2">Member</th><th className="px-3 py-2">Loan</th><th className="px-3 py-2 text-right">Due</th><th className="px-3 py-2 text-right">Collected</th><th className="px-3 py-2 text-right">Short</th></tr></thead>
                      <tbody>
                        {g.members.map((r) => {
                          const d = r.dP + r.dI;
                          return (
                            <tr key={r.l.id} className="border-t border-border/70">
                              <td className="px-4 py-2"><Link href={`/members/${r.l.memberId}`} className="font-medium text-primary hover:underline">{memberName(db, r.l.memberId)}</Link></td>
                              <td className="px-3 py-2"><Link href={`/loans/${r.l.id}`} className="hover:underline">{r.l.no}</Link></td>
                              <td className="px-3 py-2 text-right">{inr(d)}</td>
                              <td className="px-3 py-2 text-right">{inr(r.reg)}</td>
                              <td className={cn("px-3 py-2 text-right", d - r.reg > 0 && "font-medium text-danger")}>{d - r.reg > 0 ? inr(d - r.reg) : "—"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Dialog open={buckets} onOpenChange={setBuckets}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Bucket summary</DialogTitle>
            <DialogDescription>How old the overdue amounts are on the loans collected from today (as of {dshow(date)}).</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <BucketTable date={date} rows={rows} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}

function BucketTable({ date, rows }: { date: string; rows: DailyRow[] }) {
  const db = useData();
  const data = AGING.map((b) => {
    const rs = rows.filter((r) => {
      const d = loanStats(db, r.l, date).odDays;
      return d >= b.from && d <= b.to;
    });
    return { b, n: rs.length, amt: sumBy(rs, (r) => loanStats(db, r.l, date).overdue) };
  });
  const total = sumBy(data, (x) => x.amt) || 1;
  return (
    <div className="space-y-2.5">
      {data.map(({ b, n, amt }) => (
        <div key={b.name}>
          <div className="mb-1 flex items-baseline justify-between text-sm"><span className="font-medium">{b.name}</span><span className="tabular text-xs text-muted-foreground">{n} loan{n === 1 ? "" : "s"} · <b className="text-foreground">{inr(amt)}</b></span></div>
          <div className="h-2 overflow-hidden rounded-full bg-foreground/[0.07]"><div className="h-full rounded-full" style={{ width: `${(amt / total) * 100}%`, background: b.color }} /></div>
        </div>
      ))}
    </div>
  );
}
