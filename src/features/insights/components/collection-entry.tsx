"use client";

import { backDateFloor, backDateProblem, getPosition, type GeoFix } from "@/lib/domain/policy-rules";
import { recordBatches, type BatchLine } from "@/lib/domain/collection-batches";
import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Printer, ReceiptText, RotateCcw, Target, Users, Zap } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { accountOf, acctBal, activeLoans, addTxn, groupName, memberOf, recordPayment, staffName } from "@/lib/engine";
import { cn, dshort, dshow, inr, inr2, num, uid } from "@/lib/utils";
import { escapeHtml as esc, printDocument } from "@/lib/print";
import type { Loan, Member } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { distribute, effAgent, loanDue, myStaffId, sumBy, type DistMode, type LoanDue } from "../lib/calc";
import { PURPOSES, receiptsHtml } from "../lib/documents";
import { savBal, type SavingsEntry } from "@/lib/domain/savings";
import { useNavState } from "./filters";

type Status = "Pending" | "Paid" | "All";
type Entry = "Member" | "Group";
type Layout = "Combined" | "Split" | "Smart";
interface Filters { br: string; g: string; m: string; s: string; t: string; pu: string; fr: string; bk: string; mn: string; mx: string }
const NO_FILTERS: Filters = { br: "", g: "", m: "", s: "", t: "", pu: "", fr: "", bk: "", mn: "", mx: "" };

interface Row {
  l: Loan;
  m: Member;
  dd: LoanDue;
  paid: number;
  sav: number;
  grp: string;
  staff: string;
}

export default function CollectionEntryPage() {
  const db = useData();
  const confirm = useConfirm();
  const today = db.businessDate;
  const [nav, setNav] = useNavState("ins.collection", { acct: "" });
  const acct = accountOf(db, nav.acct)?.active ? nav.acct : "";

  const [date, setDate] = React.useState(today);
  const [due, setDue] = React.useState(today);
  const [status, setStatus] = React.useState<Status>("Pending");
  const [q, setQ] = React.useState("");
  const [qf, setQf] = React.useState("");
  const [F, setF] = React.useState<Filters>(NO_FILTERS);
  const [adv, setAdv] = React.useState(false);
  const [entry, setEntry] = React.useState<Entry>("Group");
  const [layout, setLayout] = React.useState<Layout>(() => (typeof window !== "undefined" && window.innerWidth < 768 ? "Smart" : "Combined"));
  const [dist, setDist] = React.useState<DistMode>("Proportional");
  const [pay, setPay] = React.useState<Record<string, string>>({});
  const [sv, setSv] = React.useState<Record<string, string>>({});
  const [sel, setSel] = React.useState<Record<string, boolean>>({});
  const [gamt, setGamt] = React.useState<Record<string, string>>({});
  const [saved, setSaved] = React.useState<{ ids: string[]; total: number } | null>(null);
  const [saving, setSaving] = React.useState(false);

  const clearEntries = () => {
    setPay({});
    setSel({});
    setSv({});
    setGamt({});
  };

  const rows = React.useMemo<Row[]>(() => {
    const needle = q.toLowerCase();
    const quick = qf.toLowerCase();
    const paidBy = new Map<string, number>();
    db.payments.filter((x) => x.date === date).forEach((x) => paidBy.set(x.loanId, (paidBy.get(x.loanId) ?? 0) + x.total));
    const out: Row[] = [];
    activeLoans(db).forEach((l) => {
      const m = memberOf(db, l.memberId);
      if (!m) return;
      if ((F.br && l.branchId !== F.br) || (F.g && l.groupId !== F.g) || (F.m && l.memberId !== F.m) || (F.s && effAgent(db, l.agentId, date) !== F.s) || (F.t && l.type !== F.t) || (F.pu && l.purpose !== F.pu) || (F.fr && l.freq !== F.fr)) return;
      if ((F.mn && l.emi < num(F.mn)) || (F.mx && l.emi > num(F.mx))) return;
      if (needle && ![m.name, m.mobile, m.code, l.no].join(" ").toLowerCase().includes(needle)) return;
      const dd = loanDue(db, l, due);
      const paid = paidBy.get(l.id) ?? 0;
      if (F.bk) {
        const late = dd.late;
        if ((F.bk === "0" && late > 0) || (F.bk === "1" && !(late >= 1 && late <= 30)) || (F.bk === "31" && !(late >= 31 && late <= 60)) || (F.bk === "61" && late < 61)) return;
      }
      if (status === "Pending" && dd.total <= 0) return;
      if (status === "Paid" && !paid) return;
      if (status === "All" && dd.total <= 0 && !paid) return;
      if (quick && !(m.name + l.no).toLowerCase().includes(quick)) return;
      out.push({ l, m, dd, paid, sav: savBal(db, m.id), grp: l.groupId ? groupName(db, l.groupId) : "—", staff: staffName(db, l.agentId) });
    });
    return out;
  }, [db, F, q, qf, date, due, status]);

  const payOf = (r: Row) => pay[r.l.id] ?? String(r.dd.total);
  const rowTotal = (r: Row) => (sel[r.l.id] ? num(payOf(r)) + num(sv[r.l.id]) : 0);
  const grand = sumBy(rows, rowTotal);
  const account = accountOf(db, acct);
  const activeFilters = Object.values(F).filter(Boolean).length;
  const members = new Set(rows.map((r) => r.m.id)).size;

  /* ---- row handlers (stable, so typing only re-renders the edited row) ---- */
  const onPay = React.useCallback((id: string, v: string) => {
    setPay((p) => ({ ...p, [id]: v }));
    if (num(v) > 0) setSel((s) => (s[id] ? s : { ...s, [id]: true }));
  }, []);
  const onSv = React.useCallback((id: string, v: string) => {
    setSv((p) => ({ ...p, [id]: v }));
    if (num(v) > 0) setSel((s) => (s[id] ? s : { ...s, [id]: true }));
  }, []);
  const onSel = React.useCallback((id: string, v: boolean) => setSel((s) => ({ ...s, [id]: v })), []);

  const setFilter = (k: keyof Filters, v: string) => {
    setF((f) => ({ ...f, [k]: v }));
    if (k !== "mn" && k !== "mx") clearEntries();
  };

  const doDistribute = (gid: string) => {
    const G = num(gamt[gid]);
    const rs = rows.filter((r) => (r.l.groupId || "") === gid && r.dd.total > 0);
    if (G <= 0) return toast.error("Enter a group amount to distribute");
    if (!rs.length) return toast.warning("No dues in this group");
    const res = distribute(rs.map((r) => ({ id: r.l.id, due: r.dd.total })), G, dist);
    setPay((p) => ({ ...p, ...Object.fromEntries(rs.map((r) => [r.l.id, String(res.given[r.l.id])])) }));
    setSel((s) => ({ ...s, ...Object.fromEntries(rs.map((r) => [r.l.id, res.given[r.l.id] > 0])) }));
    if (res.over > 0) toast.warning(`Group amount exceeds dues by ${inr(res.over)} – only ${inr(res.due)} allocated`);
  };

  const toggleGroup = (gid: string, v: boolean) =>
    setSel((s) => ({ ...s, ...Object.fromEntries(rows.filter((r) => (r.l.groupId || "") === gid && r.dd.total > 0).map((r) => [r.l.id, v])) }));

  const markPaid = () => {
    let n = 0;
    const next: Record<string, string> = {};
    rows.forEach((r) => {
      if (sel[r.l.id]) {
        next[r.l.id] = String(r.dd.total);
        n++;
      }
    });
    if (!n) toast.warning("Tick at least one row first");
    setPay((p) => ({ ...p, ...next }));
  };

  const myCenter = () => {
    clearEntries();
    setF({ ...NO_FILTERS, s: myStaffId(db) });
    setDate(today);
    setDue(today);
    setAdv(true);
  };

  const resetAll = () => {
    clearEntries();
    setF(NO_FILTERS);
    setDate(today);
    setDue(today);
    setStatus("Pending");
    setQ("");
    setQf("");
  };

  const printGrid = () => {
    const sel1 = rows.filter((r) => rowTotal(r) > 0 || sel[r.l.id]);
    const list = sel1.length ? sel1 : rows;
    const body = `<table><tr><th>#</th><th>Member</th><th>Center</th><th>Staff</th><th>Loan A/C</th><th class="r">Loan O/S</th><th class="r">Arrears</th><th class="r">Due</th><th class="r">Pay</th><th class="r">Savings</th></tr>${list
      .map(
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${esc(r.m.name)}<br>${esc(r.m.code)}</td><td>${esc(r.l.groupId ? groupName(db, r.l.groupId) : "—")}</td><td>${esc(staffName(db, r.l.agentId))}</td><td>${esc(r.l.no)}</td><td class="r">${inr(r.dd.st.out)}</td><td class="r">${inr(r.dd.od)}</td><td class="r">${inr(r.dd.total)}</td><td class="r">${inr2(num(payOf(r)))}</td><td class="r">${inr2(num(sv[r.l.id]))}</td></tr>`,
      )
      .join("")}</table>`;
    printDocument(db, `Collection Grid — ${dshow(date)}`, body);
  };

  const printAllReceipts = () => {
    const pays = db.payments.filter((x) => x.date === date);
    if (!pays.length) return toast.warning("No receipts for this date");
    printDocument(db, "Receipts", receiptsHtml(db, pays));
  };

  /* ---- save ---- */
  const save = async () => {
    if (saving) return;
    const todo = rows.filter((r) => sel[r.l.id] && (num(payOf(r)) > 0 || num(sv[r.l.id]) > 0));
    if (!acct) return toast.error("Pick a Cash / Bank Account at the top before saving");
    if (!date || date > today) return toast.error("Collection date cannot be in the future");
    const old = backDateProblem(db, date, "Collection date");
    if (old) return toast.error(old);
    if (rows.some((r) => sel[r.l.id] && (num(payOf(r)) < 0 || num(sv[r.l.id]) < 0))) return toast.error("Amounts cannot be negative");
    if (!todo.length) return toast.error("Select rows with a payable amount");
    for (const r of todo) {
      const a = num(payOf(r));
      const s = num(sv[r.l.id]);
      const raw = [pay[r.l.id], sv[r.l.id]].filter((x) => (x ?? "") !== "");
      if (raw.some((x) => !isFinite(Number(x)))) return toast.error(`${r.l.no}: enter numbers only`);
      if (a < 0 || s < 0) return toast.error("Amounts cannot be negative");
      if (s > 1e8) return toast.error(`${r.l.no}: savings amount is too large`);
      if (a > r.dd.st.out + r.dd.st.outInt) return toast.error(`${r.l.no}: amount exceeds payable`);
    }
    const ok = await confirm({ title: "Save collection", description: `Save ${todo.length} collection row${todo.length > 1 ? "s" : ""} on ${dshow(date)}?`, confirmLabel: "Save collection" });
    if (!ok) return;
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
      for (const r of todo) {
        const loan = d.loans.find((x) => x.id === r.l.id);
        if (!loan) continue;
        try {
          const a = num(payOf(r));
          if (a > 0) {
            const pay = recordPayment(d, loan, { amount: a, accountId: acct, date, type: "EMI" });
            if (geo) pay.geo = geo;
            ids.push(pay.id);
            lines.push({ agentId: effAgent(d, loan.agentId, date), groupId: loan.groupId ?? "", branchId: loan.branchId, payId: pay.id, expected: r.dd.total });
          }
          const s = Math.round(num(sv[r.l.id]) * 100) / 100;
          if (s > 0 && loan.groupId) {
            (d.savings ??= []).push({ id: uid(), groupId: loan.groupId, memberId: r.m.id, date, amount: s, type: "Deposit", note: "Collection entry" } satisfies SavingsEntry);
            addTxn(d, { date, accountId: acct, dir: "in", amount: s, type: "Member Savings", ref: "SAV", narration: `Savings · ${r.m.name}` });
          }
        } catch (e) {
          errs.push(`${r.l.no}: ${e instanceof Error ? e.message : "could not be saved"}`);
        }
      }
      if (lines.length) recordBatches(d, "Regular", date, lines);
      return { ids, errs };
    });
    setSaving(false);
    const made = useDB.getState().db!.payments.filter((p) => ids.includes(p.id));
    const total = sumBy(made, (p) => p.total);
    clearEntries();
    const msg = `Saved ${made.length} collections · ${inr2(total)}`;
    if (errs.length) toast.warning(msg);
    else toast.success(msg);
    errs.forEach((x) => toast.error(x));
    if (made.length) setSaved({ ids, total });
  };

  /* ---- grid ---- */
  const groups = React.useMemo(() => {
    const gs = new Map<string, Row[]>();
    rows.forEach((r) => gs.set(r.l.groupId || "", [...(gs.get(r.l.groupId || "") ?? []), r]));
    return [...gs.entries()];
  }, [rows]);
  const split = layout === "Split";
  const ncol = split ? 18 : 16;
  let serial = 0;

  return (
    <>
      <PageHeader
        title="Regular collection entry"
        description="Collect EMIs across centers. Use the filters to narrow the list, then enter amounts per member or per group."
        actions={
          <>
            <Button variant="outline" onClick={myCenter}><Target /> My center · today</Button>
            <Button variant="outline" onClick={printGrid}><Printer /> Print</Button>
            <Button variant="outline" onClick={printAllReceipts}><ReceiptText /> Print all receipts</Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="space-y-4 pt-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Collection date">
              <Input type="date" value={date} min={backDateFloor(db)} max={today} onChange={(e) => { const v = e.target.value > today ? today : e.target.value; if (!v) return; setDate(v); setDue(v); clearEntries(); }} aria-label="Collection date" />
            </Field>
            <Field label="Due date (up to)">
              <Input type="date" value={due} onChange={(e) => { if (!e.target.value) return; setDue(e.target.value); clearEntries(); }} aria-label="Due date" />
            </Field>
            <Field label="Cash / bank account" required className="md:col-span-2">
              <Select
                value={acct}
                onValueChange={(v) => setNav({ acct: v })}
                placeholder="Select account"
                options={db.accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: `${a.name} (${a.kind})` }))}
                aria-label="Cash or bank account"
                className={cn(!acct && "border-warning bg-warning-soft")}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Member name, mobile, loan no, member code…" className="max-w-sm" aria-label="Search members" />
            <Segmented<Status> value={status} onChange={(v) => { setStatus(v); clearEntries(); }} options={(["Pending", "Paid", "All"] as Status[]).map((v) => ({ value: v, label: v }))} />
            <Button variant="ghost" size="sm" onClick={resetAll}><RotateCcw /> Reset</Button>
          </div>
          <div>
            <button type="button" onClick={() => setAdv((v) => !v)} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary" aria-expanded={adv}>
              {adv ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />} Advanced filters
              <Badge tone={activeFilters ? "primary" : "neutral"}>{activeFilters} active</Badge>
            </button>
            {adv && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Field label="Branch"><Select value={F.br} onValueChange={(v) => setFilter("br", v)} placeholder="Any" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
                <Field label="Center / group"><Select value={F.g} onValueChange={(v) => setFilter("g", v)} placeholder="Any" options={db.groups.map((g) => ({ value: g.id, label: g.name }))} /></Field>
                <Field label="Member"><Select value={F.m} onValueChange={(v) => setFilter("m", v)} placeholder="Any" options={db.members.map((m) => ({ value: m.id, label: `${m.name} (${m.code})` }))} /></Field>
                <Field label="Collection staff"><Select value={F.s} onValueChange={(v) => setFilter("s", v)} placeholder="Any" options={db.staff.map((s) => ({ value: s.id, label: s.name }))} /></Field>
                <Field label="Loan type"><Select value={F.t} onValueChange={(v) => setFilter("t", v)} placeholder="Any" options={["Individual", "Group"].map((v) => ({ value: v, label: v }))} /></Field>
                <Field label="Loan purpose"><Select value={F.pu} onValueChange={(v) => setFilter("pu", v)} placeholder="Any" options={PURPOSES.map((v) => ({ value: v, label: v }))} /></Field>
                <Field label="EMI frequency"><Select value={F.fr} onValueChange={(v) => setFilter("fr", v)} placeholder="Any" options={["Weekly", "Fortnightly", "Monthly"].map((v) => ({ value: v, label: v }))} /></Field>
                <Field label="Overdue bucket">
                  <Select value={F.bk} onValueChange={(v) => setFilter("bk", v)} placeholder="Any" options={[{ value: "0", label: "Current (0 days)" }, { value: "1", label: "1-30 days" }, { value: "31", label: "31-60 days" }, { value: "61", label: "60+ days" }]} />
                </Field>
                <Field label="EMI amount range" className="sm:col-span-2">
                  <div className="flex items-center gap-2">
                    <Input type="number" min={0} placeholder="Min" value={F.mn} onChange={(e) => setFilter("mn", e.target.value)} aria-label="Minimum EMI" />
                    <span className="text-muted-foreground">to</span>
                    <Input type="number" min={0} placeholder="Max" value={F.mx} onChange={(e) => setFilter("mx", e.target.value)} aria-label="Maximum EMI" />
                  </div>
                </Field>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardContent className="space-y-3 pt-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Badge tone="neutral">{rows.length} rows · {members} members · Due: {dshow(due)}</Badge>
            <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
              <span className="flex flex-wrap items-center gap-2">Entry <Segmented<Entry> value={entry} onChange={setEntry} options={[{ value: "Member", label: "Member-wise" }, { value: "Group", label: "Group-wise" }]} /></span>
              <span className="flex flex-wrap items-center gap-2">Distribute by <Select value={dist} onValueChange={(v) => setDist(v as DistMode)} options={[{ value: "Proportional", label: "Proportional" }, { value: "Sequential", label: "Sequential" }]} className="h-8 w-36 text-[13px]" aria-label="Distribution method" /></span>
              <span className="flex flex-wrap items-center gap-2">Layout <Segmented<Layout> value={layout} onChange={setLayout} options={[{ value: "Combined", label: "Combined" }, { value: "Split", label: "Split" }, { value: "Smart", label: "Smart" }]} /></span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-sm font-semibold">Collection grid</p>
            <Input value={qf} onChange={(e) => setQf(e.target.value)} placeholder="Quick filter rows…" className="ml-auto max-w-[220px]" aria-label="Quick filter rows" />
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl border border-border">
              <EmptyState icon={Users} title="No collection rows match your filters" description="Try widening the due date, clearing some filters, or switching the status to All." />
            </div>
          ) : layout === "Smart" ? (
            <SmartList
              entry={entry}
              rows={rows}
              groups={groups}
              sel={sel}
              pay={pay}
              sv={sv}
              gamt={gamt}
              payOf={payOf}
              onPay={onPay}
              onSv={onSv}
              onSel={onSel}
              onGroupAmount={(gid, v) => setGamt((g) => ({ ...g, [gid]: v }))}
              onDistribute={doDistribute}
              onToggleGroup={toggleGroup}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="tabular w-full min-w-[1250px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="text-xs font-semibold text-muted-foreground">
                    {[
                      ["", ""], ["S.No", ""], ["Member", ""], ["Center", ""], ["Staff", ""], ["Loan A/C", ""], ["Saving O/S", "r"], ["Loan O/S", "r"], ["Due no", ""], ["Due date", ""], ["Late", "c"], ["Arrears", "r"],
                      ...(split ? [["Prin due", "r"], ["Int due", "r"]] : []),
                      ["Paid", "r"], ["Pay (P+I)", "r"], ["Savings", "r"], ["Total", "r"],
                    ].map(([h, a], i) => (
                      <th key={i} scope="col" className={cn("whitespace-nowrap border-b border-border bg-muted/60 px-3 py-2.5", a === "r" ? "text-right" : a === "c" ? "text-center" : "text-left")}>
                        {h || (i === 0 && <span className="sr-only">Select</span>)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {entry === "Member"
                    ? rows.map((r) => (
                        <GridRow key={r.l.id} r={r} n={++serial} split={split} checked={!!sel[r.l.id]} pay={payOf(r)} sv={sv[r.l.id] ?? ""} onPay={onPay} onSv={onSv} onSel={onSel} />
                      ))
                    : groups.map(([gid, rs]) => {
                        const payable = rs.filter((r) => r.dd.total > 0);
                        const allSel = payable.length > 0 && payable.every((r) => sel[r.l.id]);
                        return (
                          <React.Fragment key={gid || "_ind"}>
                            <tr className="bg-warning-soft/60">
                              <td className="border-b border-border/70 px-3 py-2">
                                <Checkbox checked={allSel} onCheckedChange={(v) => toggleGroup(gid, v === true)} aria-label={`Select all in ${gid ? groupName(db, gid) : "individual loans"}`} />
                              </td>
                              <td colSpan={ncol - 1} className="border-b border-border/70 px-3 py-2">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                  <b className="flex items-center gap-1.5"><Users className="size-4 text-muted-foreground" />{gid ? groupName(db, gid) : "Individual loans"}</b>
                                  <span className="text-xs text-muted-foreground">{rs.length} member{rs.length > 1 ? "s" : ""} · Due {inr(sumBy(rs, (r) => r.dd.total))}</span>
                                  <span className="ml-auto flex items-center gap-2">
                                    {gid && (
                                      <>
                                        <label htmlFor={`g-${gid}`} className="text-xs text-muted-foreground">GROUP AMOUNT ₹</label>
                                        <Input id={`g-${gid}`} type="number" min={0} value={gamt[gid] ?? ""} placeholder="0" onChange={(e) => setGamt((g) => ({ ...g, [gid]: e.target.value }))} className="h-8 w-28 text-right" />
                                        <Button size="sm" onClick={() => doDistribute(gid)}>Distribute</Button>
                                      </>
                                    )}
                                    <span className="text-xs text-muted-foreground">allocated {inr(sumBy(rs, (r) => (sel[r.l.id] ? num(payOf(r)) : 0)))}</span>
                                  </span>
                                </div>
                              </td>
                            </tr>
                            {rs.map((r) => (
                              <GridRow key={r.l.id} r={r} n={++serial} split={split} checked={!!sel[r.l.id]} pay={payOf(r)} sv={sv[r.l.id] ?? ""} onPay={onPay} onSv={onSv} onSel={onSel} />
                            ))}
                          </React.Fragment>
                        );
                      })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="z-10 flex sm:sticky sm:bottom-3 flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-5 py-3 shadow-[var(--shadow-pop)]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total collection</p>
          <p className="tabular text-xl font-semibold text-success" data-testid="grand-total">{inr2(grand)}</p>
        </div>
        {account ? <span className="text-[13px] text-success">{account.name}: {inr2(acctBal(db, account.id))} available</span> : <span className="text-[13px] text-warning">Select an account to save</span>}
        <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
          <Button variant="outline" className="max-sm:w-full max-sm:whitespace-normal" onClick={markPaid}><Zap /> Mark all selected as fully paid</Button>
          <Button variant="success" className="max-sm:w-full" onClick={save} loading={saving}>Save all collection</Button>
        </div>
      </div>

      <Dialog open={!!saved} onOpenChange={(o) => !o && setSaved(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Collection saved</DialogTitle>
            <DialogDescription>{saved?.ids.length} receipts · {inr2(saved?.total ?? 0)}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-sm text-muted-foreground">The receipts were posted to {account?.name ?? "the selected account"}. You can print them now or find them later in the daily collection summary.</p>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => { const ids = saved?.ids ?? []; printDocument(db, "Receipts", receiptsHtml(db, db.payments.filter((p) => ids.includes(p.id)))); }}>Print receipts</Button>
            <Button onClick={() => setSaved(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface GridRowProps {
  r: Row;
  n: number;
  split: boolean;
  checked: boolean;
  pay: string;
  sv: string;
  onPay: (id: string, v: string) => void;
  onSv: (id: string, v: string) => void;
  onSel: (id: string, v: boolean) => void;
}

const GridRow = React.memo(function GridRow({ r, n, split, checked, pay, sv, onPay, onSv, onSel }: GridRowProps) {
  const id = r.l.id;
  const disabled = r.dd.total <= 0;
  const total = checked ? num(pay) + num(sv) : 0;
  const next = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const all = Array.from(e.currentTarget.closest("table")?.querySelectorAll<HTMLInputElement>("input[data-pay]:not(:disabled)") ?? []);
    all[all.indexOf(e.currentTarget) + 1]?.focus();
  };
  const cell = "whitespace-nowrap border-b border-border/70 px-3 py-2 align-middle";
  const field = "h-8 px-2 text-right";
  return (
    <tr className={cn("transition-colors hover:bg-primary-soft/40", checked && "bg-primary-soft/60")}>
      <td className={cell}>
        <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onSel(id, v === true)} aria-label={`Select ${r.m.name}`} />
      </td>
      <td className={cell}>{n}</td>
      <td className={cell}>
        <Link href={`/members/${r.m.id}`} className="font-medium text-primary hover:underline">{r.m.name}</Link>
        <p className="text-xs text-muted-foreground">{r.m.code}</p>
      </td>
      <td className={cell}>{r.grp}</td>
      <td className={cell}>{r.staff}</td>
      <td className={cell}><Link href={`/loans/${id}`} className="text-primary hover:underline">{r.l.no}</Link></td>
      <td className={cn(cell, "text-right")}>{inr(r.sav)}</td>
      <td className={cn(cell, "text-right")}>{inr(r.dd.st.out)}</td>
      <td className={cell}>{r.dd.st.paidCnt + 1}/{r.dd.st.total}</td>
      <td className={cell}>{r.dd.first ? dshort(r.dd.first.due) : "—"}</td>
      <td className={cn(cell, "text-center", r.dd.late && "text-danger")}>{r.dd.late || "—"}</td>
      <td className={cn(cell, "text-right", r.dd.od && "text-danger")}>{r.dd.od ? inr(r.dd.od) : "—"}</td>
      {split && (
        <>
          <td className={cn(cell, "text-right")}>{inr(r.dd.p)}</td>
          <td className={cn(cell, "text-right")}>{inr(r.dd.i)}</td>
        </>
      )}
      <td className={cn(cell, "text-right")}>{r.paid ? inr(r.paid) : "—"}</td>
      <td className={cn(cell, "min-w-28")}>
        <Input type="number" min={0} step="0.01" data-pay={id} value={pay} disabled={disabled} className={field} aria-label={`Amount for ${r.m.name}`} onFocus={(e) => e.currentTarget.select()} onKeyDown={next} onChange={(e) => onPay(id, e.target.value)} />
      </td>
      <td className={cn(cell, "w-24")}>
        {r.l.groupId ? <Input type="number" min={0} step="1" value={sv} placeholder="0" className={field} aria-label={`Savings for ${r.m.name}`} onFocus={(e) => e.currentTarget.select()} onChange={(e) => onSv(id, e.target.value)} /> : <span className="text-muted-foreground">—</span>}
      </td>
      <td className={cn(cell, "text-right font-semibold")}>{inr2(total)}</td>
    </tr>
  );
});


/* ------------------------------------------------------------------ Smart layout
   One card per loan instead of a wide table: the same entry, laid out for phones and tablets. */
interface SmartListProps {
  entry: Entry;
  rows: Row[];
  groups: [string, Row[]][];
  sel: Record<string, boolean>;
  pay: Record<string, string>;
  sv: Record<string, string>;
  gamt: Record<string, string>;
  payOf: (r: Row) => string;
  onPay: (id: string, v: string) => void;
  onSv: (id: string, v: string) => void;
  onSel: (id: string, v: boolean) => void;
  onGroupAmount: (gid: string, v: string) => void;
  onDistribute: (gid: string) => void;
  onToggleGroup: (gid: string, v: boolean) => void;
}

function SmartList({ entry, rows, groups, sel, sv, gamt, payOf, onPay, onSv, onSel, onGroupAmount, onDistribute, onToggleGroup }: SmartListProps) {
  const db = useData();
  const card = (r: Row) => <SmartCard key={r.l.id} r={r} checked={!!sel[r.l.id]} pay={payOf(r)} sv={sv[r.l.id] ?? ""} onPay={onPay} onSv={onSv} onSel={onSel} />;
  if (entry === "Member") return <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">{rows.map(card)}</div>;
  return (
    <div className="space-y-4">
      {groups.map(([gid, rs]) => {
        const payable = rs.filter((r) => r.dd.total > 0);
        const allSel = payable.length > 0 && payable.every((r) => sel[r.l.id]);
        return (
          <section key={gid || "_ind"} aria-label={gid ? groupName(db, gid) : "Individual loans"} className="rounded-2xl border border-border">
            <header className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-t-2xl bg-warning-soft/60 px-3 py-2.5">
              <Checkbox checked={allSel} onCheckedChange={(v) => onToggleGroup(gid, v === true)} aria-label={`Select all in ${gid ? groupName(db, gid) : "individual loans"}`} />
              <div className="min-w-0 flex-1">
                <b className="flex items-center gap-1.5 text-sm"><Users className="size-4 shrink-0 text-muted-foreground" /><span className="truncate">{gid ? groupName(db, gid) : "Individual loans"}</span></b>
                <span className="text-xs text-muted-foreground">{rs.length} member{rs.length > 1 ? "s" : ""} · Due {inr(sumBy(rs, (r) => r.dd.total))} · allocated {inr(sumBy(rs, (r) => (sel[r.l.id] ? num(payOf(r)) : 0)))}</span>
              </div>
              {gid && (
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <Input type="number" min={0} inputMode="decimal" value={gamt[gid] ?? ""} placeholder="Group amount ₹" onChange={(e) => onGroupAmount(gid, e.target.value)} className="h-9 min-w-0 flex-1 text-right sm:w-36" aria-label={`Group amount for ${groupName(db, gid)}`} />
                  <Button size="sm" onClick={() => onDistribute(gid)}>Distribute</Button>
                </div>
              )}
            </header>
            <div className="grid gap-2.5 p-2.5 md:grid-cols-2 xl:grid-cols-3">{rs.map(card)}</div>
          </section>
        );
      })}
    </div>
  );
}

const SmartCard = React.memo(function SmartCard({ r, checked, pay, sv, onPay, onSv, onSel }: { r: Row; checked: boolean; pay: string; sv: string; onPay: (id: string, v: string) => void; onSv: (id: string, v: string) => void; onSel: (id: string, v: boolean) => void }) {
  const id = r.l.id;
  const disabled = r.dd.total <= 0;
  const total = checked ? num(pay) + num(sv) : 0;
  return (
    <div className={cn("rounded-xl border p-3 transition-colors", checked ? "border-primary/50 bg-primary-soft/50" : "border-border bg-card", disabled && "opacity-70")}>
      <div className="flex items-start gap-2.5">
        <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onSel(id, v === true)} aria-label={`Select ${r.m.name}`} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <Link href={`/members/${r.m.id}`} className="block truncate text-[14.5px] font-semibold text-primary hover:underline">{r.m.name}</Link>
          <p className="truncate text-xs text-muted-foreground">{r.m.code} · <Link href={`/loans/${id}`} className="hover:underline">{r.l.no}</Link></p>
        </div>
        {r.dd.late > 0 && <Badge tone="danger">{r.dd.late}d late</Badge>}
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
        <div><dt className="text-muted-foreground">Due</dt><dd className="tabular text-[13px] font-semibold">{inr(r.dd.total)}</dd></div>
        <div><dt className="text-muted-foreground">Arrears</dt><dd className={cn("tabular text-[13px] font-semibold", r.dd.od && "text-danger")}>{r.dd.od ? inr(r.dd.od) : "—"}</dd></div>
        <div><dt className="text-muted-foreground">Loan O/S</dt><dd className="tabular text-[13px] font-semibold">{inr(r.dd.st.out)}</dd></div>
      </dl>
      <div className="mt-2.5 flex items-end gap-2">
        <label className="min-w-0 flex-1 text-xs text-muted-foreground">
          Pay (P+I)
          <Input type="number" min={0} step="0.01" inputMode="decimal" value={pay} disabled={disabled} className="mt-1 h-10 text-right text-base" aria-label={`Amount for ${r.m.name}`} onFocus={(e) => e.currentTarget.select()} onChange={(e) => onPay(id, e.target.value)} />
        </label>
        {r.l.groupId && (
          <label className="w-24 text-xs text-muted-foreground">
            Savings
            <Input type="number" min={0} step="1" inputMode="decimal" value={sv} placeholder="0" className="mt-1 h-10 text-right text-base" aria-label={`Savings for ${r.m.name}`} onFocus={(e) => e.currentTarget.select()} onChange={(e) => onSv(id, e.target.value)} />
          </label>
        )}
        <div className="w-20 text-right text-xs text-muted-foreground">Total<p className="tabular mt-1 pb-2 text-[13px] font-semibold text-foreground">{inr2(total)}</p></div>
      </div>
    </div>
  );
});
