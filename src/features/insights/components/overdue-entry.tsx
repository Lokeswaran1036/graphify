"use client";

import * as React from "react";
import Link from "next/link";
import { AlarmClock, CheckCircle2, Printer, RotateCcw, Zap } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { accountOf, acctBal, groupName, memberOf, recordPayment, staffName } from "@/lib/engine";
import { backDateProblem, getPosition, type GeoFix } from "@/lib/domain/policy-rules";
import { recordBatches, type BatchLine } from "@/lib/domain/collection-batches";
import { printDocument } from "@/lib/print";
import { cn, inr, inr2, num } from "@/lib/utils";
import type { Loan, Member } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/feedback";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { activeWithStats, effAgent, sumBy } from "../lib/calc";
import { receiptsHtml } from "../lib/documents";
import { useNavState } from "./filters";

const BUCKETS = [
  { value: "1", label: "1-30 days", from: 1, to: 30 },
  { value: "31", label: "31-60 days", from: 31, to: 60 },
  { value: "61", label: "61-90 days", from: 61, to: 90 },
  { value: "91", label: "90+ days", from: 91, to: 99999 },
];

interface Filters { br: string; g: string; m: string; s: string; bk: string }
const NONE: Filters = { br: "", g: "", m: "", s: "", bk: "" };

interface Row {
  l: Loan;
  m: Member;
  overdue: number;
  days: number;
  out: number;
  agent: string;
}

/** Batch-collect overdue (arrears) from many loans on one screen: type the amount per row, leave 0 to skip. */
export default function OverdueEntryPage() {
  const db = useData();
  const confirm = useConfirm();
  const today = db.businessDate;
  const [nav, setNav] = useNavState("ins.collection", { acct: "" });
  const acct = accountOf(db, nav.acct)?.active ? nav.acct : "";
  const [F, setF] = React.useState<Filters>(NONE);
  const [pay, setPay] = React.useState<Record<string, string>>({});
  const [sel, setSel] = React.useState<Record<string, boolean>>({});
  const [saving, setSaving] = React.useState(false);

  const rows = React.useMemo<Row[]>(() => {
    const b = BUCKETS.find((x) => x.value === F.bk);
    return activeWithStats(db)
      .filter((r) => r.s.overdue > 0)
      .filter((r) => (!F.br || r.l.branchId === F.br) && (!F.g || r.l.groupId === F.g) && (!F.m || r.l.memberId === F.m) && (!F.s || effAgent(db, r.l.agentId, today) === F.s))
      .filter((r) => !b || (r.s.odDays >= b.from && r.s.odDays <= b.to))
      .map((r): Row | null => {
        const m = memberOf(db, r.l.memberId);
        return m ? { l: r.l, m, overdue: r.s.overdue, days: r.s.odDays, out: r.s.out, agent: staffName(db, effAgent(db, r.l.agentId, today)) } : null;
      })
      .filter((r): r is Row => !!r)
      .sort((a, b2) => b2.days - a.days);
  }, [db, F, today]);

  const entered = sumBy(rows, (r) => (sel[r.l.id] ? num(pay[r.l.id]) : 0));
  const chosen = rows.filter((r) => sel[r.l.id] && num(pay[r.l.id]) > 0);
  const account = accountOf(db, acct);
  const allSel = rows.length > 0 && rows.every((r) => sel[r.l.id]);

  const setRow = (id: string, v: string) => {
    setPay((p) => ({ ...p, [id]: v }));
    if (num(v) > 0) setSel((s) => (s[id] ? s : { ...s, [id]: true }));
  };
  const fillFull = (rs: Row[]) => {
    setPay((p) => ({ ...p, ...Object.fromEntries(rs.map((r) => [r.l.id, String(r.overdue)])) }));
    setSel((s) => ({ ...s, ...Object.fromEntries(rs.map((r) => [r.l.id, true])) }));
  };
  const toggleAll = (on: boolean) => setSel(Object.fromEntries(rows.map((r) => [r.l.id, on])));
  const clear = () => {
    setPay({});
    setSel({});
  };
  const setFilter = (k: keyof Filters, v: string) => {
    setF((f) => ({ ...f, [k]: v }));
    clear();
  };

  const save = async () => {
    if (saving) return;
    if (!acct) return toast.error("Pick a Cash / Bank Account at the top before saving");
    if (!chosen.length) return toast.error("Enter an amount for at least one overdue loan");
    for (const r of chosen) {
      const a = num(pay[r.l.id]);
      if (!isFinite(Number(pay[r.l.id])) || a <= 0) return toast.error(`${r.l.no}: enter a valid amount`);
      if (a > r.overdue) return toast.error(`${r.l.no}: ${inr(a)} is more than the overdue ${inr(r.overdue)}. Use Regular collection entry for current dues`);
    }
    const old = backDateProblem(db, today, "Collection date");
    if (old) return toast.error(old);
    if (!(await confirm({ title: "Save overdue collection", description: `Collect ${inr2(sumBy(chosen, (r) => num(pay[r.l.id])))} from ${chosen.length} overdue loan${chosen.length > 1 ? "s" : ""} into ${account?.name}?`, confirmLabel: "Save collection" }))) return;
    let geo: GeoFix | undefined;
    if (db.policy.gpsOnCollect) {
      try {
        geo = await getPosition();
      } catch (e) {
        return toast.error(e instanceof Error ? e.message : "GPS location is required to record a collection");
      }
    }
    setSaving(true);
    const { ids, errs } = useDB.getState().update((d) => {
      const ids: string[] = [];
      const errs: string[] = [];
      const lines: BatchLine[] = [];
      for (const r of chosen) {
        const loan = d.loans.find((x) => x.id === r.l.id);
        if (!loan) continue;
        try {
          const p = recordPayment(d, loan, { amount: num(pay[r.l.id]), accountId: acct, date: today, type: "EMI" });
          if (geo) p.geo = geo;
          ids.push(p.id);
          lines.push({ agentId: effAgent(d, loan.agentId, today), groupId: loan.groupId ?? "", branchId: loan.branchId, payId: p.id, expected: r.overdue });
        } catch (e) {
          errs.push(`${r.l.no}: ${e instanceof Error ? e.message : "could not be saved"}`);
        }
      }
      if (lines.length) recordBatches(d, "Overdue", today, lines);
      return { ids, errs };
    });
    setSaving(false);
    const made = useDB.getState().db!.payments.filter((p) => ids.includes(p.id));
    clear();
    const msg = `Saved ${made.length} overdue collection${made.length === 1 ? "" : "s"} · ${inr2(sumBy(made, (p) => p.total))}`;
    if (errs.length) toast.warning(msg);
    else toast.success(msg);
    errs.forEach((x) => toast.error(x));
    if (made.length && (await confirm({ title: "Print receipts?", description: `${made.length} receipt${made.length > 1 ? "s were" : " was"} issued.`, confirmLabel: "Print receipts" })))
      printDocument(db, "Receipts", receiptsHtml(useDB.getState().db!, made));
  };

  const activeFilters = Object.values(F).filter(Boolean).length;

  return (
    <>
      <PageHeader
        title="Overdue collection entry"
        description="Collect arrears from many loans in one screen. Type the amount per row, or fill the full overdue; leave a row empty to skip it."
        backHref="/collection"
        actions={<Button variant="outline" onClick={() => rows.length ? printDocument(db, "Overdue list", overdueHtml(db, rows)) : toast.warning("No overdue loans to print")}><Printer /> Print list</Button>}
      />

      <Card className="mb-4">
        <CardContent className="space-y-4 pt-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Field label="Branch"><Select value={F.br} onValueChange={(v) => setFilter("br", v)} placeholder="All" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
            <Field label="Group / center"><Select value={F.g} onValueChange={(v) => setFilter("g", v)} placeholder="All" options={db.groups.map((g) => ({ value: g.id, label: g.name }))} /></Field>
            <Field label="Member"><Select value={F.m} onValueChange={(v) => setFilter("m", v)} placeholder="All" options={db.members.map((m) => ({ value: m.id, label: `${m.name} (${m.code})` }))} /></Field>
            <Field label="Field agent"><Select value={F.s} onValueChange={(v) => setFilter("s", v)} placeholder="All" options={db.staff.map((s) => ({ value: s.id, label: s.name }))} /></Field>
            <Field label="Days overdue"><Select value={F.bk} onValueChange={(v) => setFilter("bk", v)} placeholder="Any" options={BUCKETS.map((b) => ({ value: b.value, label: b.label }))} /></Field>
            <Field label="Cash / bank account" required>
              <Select value={acct} onValueChange={(v) => setNav({ acct: v })} placeholder="Select account" options={db.accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: `${a.name} (${a.kind})` }))} aria-label="Cash or bank account" className={cn(!acct && "border-warning bg-warning-soft")} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={activeFilters ? "primary" : "neutral"}>{activeFilters} filter{activeFilters === 1 ? "" : "s"} on</Badge>
            <Button variant="ghost" size="sm" onClick={() => { setF(NONE); clear(); }}><RotateCcw /> Clear</Button>
          </div>
        </CardContent>
      </Card>

      <Grid cols={3} className="mb-4">
        <StatCard label="Overdue loans (filtered)" value={rows.length} icon={AlarmClock} tone={rows.length ? "danger" : "default"} />
        <StatCard label="Total overdue amount" value={inr(sumBy(rows, (r) => r.overdue))} tone="danger" />
        <StatCard label="Entered to collect" value={inr2(entered)} tone="success" sub={`${chosen.length} loan${chosen.length === 1 ? "" : "s"} selected`} />
      </Grid>

      {rows.length === 0 ? (
        <Card><EmptyState icon={CheckCircle2} title="No overdue loans match your filters" description="Either everything is collected or the filters are too narrow." /></Card>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-[13px] font-medium"><Checkbox checked={allSel} onCheckedChange={(v) => toggleAll(v === true)} aria-label="Select all overdue loans" /> Select all ({rows.length})</label>
            <Button variant="outline" size="sm" onClick={() => fillFull(rows.filter((r) => sel[r.l.id]))} disabled={!rows.some((r) => sel[r.l.id])}><Zap /> Fill full overdue for selected</Button>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <div key={r.l.id} className={cn("rounded-xl border p-3 transition-colors", sel[r.l.id] ? "border-primary/50 bg-primary-soft/50" : "border-border bg-card")}>
                <div className="flex items-start gap-2.5">
                  <Checkbox checked={!!sel[r.l.id]} onCheckedChange={(v) => setSel((s) => ({ ...s, [r.l.id]: v === true }))} aria-label={`Select ${r.m.name}`} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/members/${r.m.id}`} className="block truncate text-[14.5px] font-semibold text-primary hover:underline">{r.m.name}</Link>
                    <p className="truncate text-xs text-muted-foreground"><Link href={`/loans/${r.l.id}`} className="hover:underline">{r.l.no}</Link> · {r.l.groupId ? groupName(db, r.l.groupId) : "Individual"} · {r.agent}</p>
                  </div>
                  <Badge tone={r.days > 60 ? "danger" : r.days > 30 ? "warning" : "neutral"}>{r.days}d</Badge>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-center text-xs">
                  <div><dt className="text-muted-foreground">Overdue</dt><dd className="tabular text-[13px] font-semibold text-danger">{inr(r.overdue)}</dd></div>
                  <div><dt className="text-muted-foreground">Loan O/S</dt><dd className="tabular text-[13px] font-semibold">{inr(r.out)}</dd></div>
                </dl>
                <div className="mt-2.5 flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs text-muted-foreground">
                    Amount to collect
                    <Input type="number" min={0} step="0.01" inputMode="decimal" value={pay[r.l.id] ?? ""} placeholder="0" className="mt-1 h-10 text-right text-base" aria-label={`Amount for ${r.m.name}`} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setRow(r.l.id, e.target.value)} />
                  </label>
                  <Button variant="outline" size="sm" className="mb-0.5" onClick={() => fillFull([r])}>Full</Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="z-10 mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-5 py-3 shadow-[var(--shadow-pop)] sm:sticky sm:bottom-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total collection</p>
          <p className="tabular text-xl font-semibold text-success">{inr2(entered)}</p>
        </div>
        {account ? <span className="text-[13px] text-success">{account.name}: {inr2(acctBal(db, account.id))} available</span> : <span className="text-[13px] text-warning">Select an account to save</span>}
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={clear} disabled={!entered}><span className="sm:hidden">Clear</span><span className="max-sm:hidden">Clear entries</span></Button>
          <Button variant="success" className="flex-1 sm:flex-none" onClick={save} loading={saving} disabled={!rows.length}><span className="sm:hidden">Save</span><span className="max-sm:hidden">Save overdue collection</span></Button>
        </div>
      </div>
    </>
  );
}

function overdueHtml(db: ReturnType<typeof useData>, rows: Row[]) {
  const e = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return `<table><tr><th>#</th><th>Member</th><th>Loan</th><th>Group</th><th>Agent</th><th class="r">Days</th><th class="r">Overdue</th><th class="r">Outstanding</th></tr>${rows
    .map((r, i) => `<tr><td>${i + 1}</td><td>${e(r.m.name)}<br>${e(r.m.code)}</td><td>${e(r.l.no)}</td><td>${e(r.l.groupId ? groupName(db, r.l.groupId) : "—")}</td><td>${e(r.agent)}</td><td class="r">${r.days}</td><td class="r">${inr(r.overdue)}</td><td class="r">${inr(r.out)}</td></tr>`)
    .join("")}<tr><th colspan="6">Total</th><th class="r">${inr(sumBy(rows, (r) => r.overdue))}</th><th class="r">${inr(sumBy(rows, (r) => r.out))}</th></tr></table>`;
}
