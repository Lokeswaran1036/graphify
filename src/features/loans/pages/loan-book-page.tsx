"use client";

import { Can } from "@/components/ui/can";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, FileText, Plus, X } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { branchName, groupName, loanStats, memberName, memberOf, staffName } from "@/lib/engine";
import { allLoans, isRequest, type LoanRequest } from "@/lib/domain/loan-requests";
import { dshort, inr } from "@/lib/utils";
import { printDocument } from "@/lib/print";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Input, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { LoanStatusBadge } from "../components/loan-status-badge";
import { PACKET_CSS, loanCardHtml } from "../lib/documents";
import { branchOptions, groupOptions, staffOptions } from "../lib/options";

type Pill = "All" | "Active" | "Overdue" | "Closed";
interface Filters {
  pill: Pill;
  br?: string; q?: string; st?: string; mode?: string; g?: string; sch?: string; ag?: string; from?: string; to?: string;
}
const PILLS: Pill[] = ["All", "Active", "Overdue", "Closed"];
const STATUSES = ["Active", "Closed", "Pending", "Approved", "Rejected", "Voided"];

interface Row { loan: LoanRequest; out: number; due: number; paidCnt: number; total: number; odDays: number }

export function LoanBookPage() {
  const db = useData();
  const router = useRouter();
  const [f, setF] = React.useState<Filters>(() => ({ pill: "All", ...(db.nav?.lf2 as Partial<Filters> | undefined) }));

  const change = (p: Partial<Filters>) => {
    const next = { ...f, ...p };
    setF(next);
    useDB.getState().update((d) => { (d.nav ??= {}).lf2 = next; });
  };
  const [more, setMore] = React.useState(false); // phones: secondary filters stay folded until asked for
  const clear = () => change({ pill: "All", br: "", q: "", st: "", mode: "", g: "", sch: "", ag: "", from: "", to: "" });

  const rows = React.useMemo<Row[]>(() => {
    const q = (f.q ?? "").trim().toLowerCase();
    return allLoans(db)
      .map((loan) => {
        const live = loan.status === "Active";
        const s = loanStats(db, loan);
        return { loan, out: live ? s.out : 0, due: live ? s.overdue : 0, paidCnt: isRequest(db, loan) ? 0 : s.paidCnt, total: s.total, odDays: live ? s.odDays : 0 };
      })
      .filter(({ loan: l, due }) => {
        if (f.pill === "Active" && l.status !== "Active") return false;
        if (f.pill === "Closed" && l.status !== "Closed") return false;
        if (f.pill === "Overdue" && !(l.status === "Active" && due > 0)) return false;
        if (f.br && l.branchId !== f.br) return false;
        if (f.st && l.status !== f.st) return false;
        if (f.mode && (l.type || "Individual") !== f.mode) return false;
        if (f.g && l.groupId !== f.g) return false;
        if (f.sch && l.productId !== f.sch) return false;
        if (f.ag && l.agentId !== f.ag) return false;
        if (f.from && l.disbDate < f.from) return false;
        if (f.to && l.disbDate > f.to) return false;
        if (q && ![l.no, memberName(db, l.memberId), memberOf(db, l.memberId)?.mobile].join(" ").toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.loan.no.localeCompare(a.loan.no));
  }, [db, f]);

  type Chip = { label: string; clear: Partial<Filters> };
  const chips = ([
    f.br ? { label: `Branch: ${branchName(db, f.br)}`, clear: { br: "" } } : null,
    f.st ? { label: `Status: ${f.st}`, clear: { st: "" } } : null,
    f.mode ? { label: `Mode: ${f.mode}`, clear: { mode: "" } } : null,
    f.g ? { label: `Group: ${groupName(db, f.g)}`, clear: { g: "" } } : null,
    f.sch ? { label: `Scheme: ${db.products.find((p) => p.id === f.sch)?.name ?? "—"}`, clear: { sch: "" } } : null,
    f.ag ? { label: `Agent: ${staffName(db, f.ag)}`, clear: { ag: "" } } : null,
    f.from || f.to ? { label: `Loan date: ${f.from ? dshort(f.from) : "…"} to ${f.to ? dshort(f.to) : "…"}`, clear: { from: "", to: "" } } : null,
  ] as (Chip | null)[]).filter((c): c is Chip => !!c);

  const columns: Column<Row>[] = [
    { id: "no", header: "Loan no", accessor: (r) => r.loan.no, cell: (r) => <Link href={`/loans/${r.loan.id}`} className="whitespace-nowrap font-medium text-primary hover:underline">{r.loan.no}</Link> },
    { id: "member", header: "Member", accessor: (r) => memberName(db, r.loan.memberId), cell: (r) => <Link href={`/members/${r.loan.memberId}`} className="hover:text-primary hover:underline">{memberName(db, r.loan.memberId)}</Link> },
    { id: "group", header: "Group", accessor: (r) => (r.loan.groupId ? groupName(db, r.loan.groupId) : "") },
    { id: "amount", header: "Amount", align: "right", accessor: (r) => r.loan.amount, cell: (r) => inr(r.loan.amount) },
    { id: "out", header: "Outstanding", align: "right", accessor: (r) => r.out, cell: (r) => (r.loan.status === "Active" ? inr(r.out) : "—") },
    { id: "emi", header: "EMI", align: "right", accessor: (r) => r.loan.emi, cell: (r) => inr(r.loan.emi) },
    { id: "due", header: "Due", align: "right", accessor: (r) => r.due, cell: (r) => (r.loan.status === "Active" ? <span className={r.due ? "font-medium text-danger" : ""}>{inr(r.due)}</span> : "—") },
    { id: "emis", header: "EMIs", accessor: (r) => r.paidCnt, cell: (r) => `${r.paidCnt}/${r.total}` },
    { id: "od", header: "Overdue", align: "right", accessor: (r) => r.odDays, cell: (r) => (r.odDays ? <span className="font-medium text-danger">{r.odDays}d</span> : "—") },
    { id: "status", header: "Status", accessor: (r) => r.loan.status, cell: (r) => <LoanStatusBadge status={r.loan.status} /> },
    { id: "date", header: "Date", accessor: (r) => r.loan.disbDate, cell: (r) => dshort(r.loan.disbDate), exportValue: (r) => r.loan.disbDate },
    {
      id: "actions", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {r.loan.status === "Active" && <Button asChild size="sm"><Link href={`/loans/${r.loan.id}/pay`}>Pay</Link></Button>}
          <Button asChild size="sm" variant="outline"><Link href={`/loans/${r.loan.id}`}>View</Link></Button>
          <Button size="sm" variant="ghost" aria-label={`Print loan card ${r.loan.no}`} onClick={() => printDocument(db, `Loan Card — ${r.loan.no}`, loanCardHtml(db, r.loan), PACKET_CSS)}><FileText /> Card</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="MFI loan book"
        description="Every loan and loan request, with repayment status."
        actions={<Can perm="loan.create"><Button asChild><Link href="/loans/new"><Plus /> New MFI loan</Link></Button></Can>}
      />

      <Card className="mb-5">
        <CardContent className="space-y-4 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented value={f.pill} onChange={(pill) => change({ pill })} options={PILLS.map((p) => ({ value: p, label: p }))} />
            <span className="tabular text-[13px] text-muted-foreground">{rows.length} {rows.length === 1 ? "loan" : "loans"}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Search" className="sm:col-span-2"><Input value={f.q ?? ""} onChange={(e) => change({ q: e.target.value })} placeholder="Loan no, member name or mobile" /></Field>
            <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="col-span-full flex h-11 items-center justify-between rounded-xl border border-input px-3 text-sm font-medium sm:hidden">
              <span>{more ? "Hide filters" : "More filters"}{chips.length > 0 && <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary">{chips.length} on</span>}</span>
              <ChevronDown className={more ? "size-4 rotate-180 transition-transform" : "size-4 transition-transform"} />
            </button>
            <div className={more ? "col-span-full grid gap-3 sm:contents" : "hidden sm:contents"}>
            <Field label="Branch"><Select value={f.br ?? ""} onValueChange={(br) => change({ br })} placeholder="All branches" options={branchOptions(db)} /></Field>
            <Field label="Status"><Select value={f.st ?? ""} onValueChange={(st) => change({ st })} placeholder="All statuses" options={STATUSES.map((s) => ({ value: s, label: s }))} /></Field>
            <Field label="Lending mode"><Select value={f.mode ?? ""} onValueChange={(mode) => change({ mode })} placeholder="Individual and group" options={[{ value: "Individual", label: "Individual" }, { value: "Group", label: "Group" }]} /></Field>
            <Field label="Group"><Select value={f.g ?? ""} onValueChange={(g) => change({ g })} placeholder="All groups" options={groupOptions(db)} /></Field>
            <Field label="Scheme"><Select value={f.sch ?? ""} onValueChange={(sch) => change({ sch })} placeholder="All schemes" options={db.products.map((p) => ({ value: p.id, label: p.name }))} /></Field>
            <Field label="Field agent"><Select value={f.ag ?? ""} onValueChange={(ag) => change({ ag })} placeholder="All agents" options={staffOptions(db)} /></Field>
            <Field label="Loan date from"><Input type="date" value={f.from ?? ""} onChange={(e) => change({ from: e.target.value })} /></Field>
            <Field label="Loan date to"><Input type="date" value={f.to ?? ""} onChange={(e) => change({ to: e.target.value })} /></Field>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {chips.map((c) => (
              <span key={c.label} className="inline-flex items-center gap-1 rounded-full bg-primary-soft py-0.5 pl-2.5 pr-1 text-xs font-medium text-primary">
                {c.label}
                <button type="button" aria-label={`Remove filter ${c.label}`} onClick={() => change(c.clear)} className="grid size-4 place-items-center rounded-full hover:bg-primary/15"><X className="size-3" /></button>
              </span>
            ))}
            <Button variant="ghost" size="sm" onClick={clear}>Clear all</Button>
          </div>
        </CardContent>
      </Card>

      <DataTable
        name="mfi-loan-book"
        columns={columns}
        rows={rows}
        searchable={false}
        getRowId={(r) => r.loan.id}
        onRowClick={(r) => router.push(`/loans/${r.loan.id}`)}
        rowClassName={(r) => (r.due ? "bg-danger-soft/40" : undefined)}
        empty={
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium">{db.loans.length + (db.loanReqs?.length ?? 0) ? "No loans match these filters" : "No loans yet"}</p>
            <p className="mt-1 text-[13px] text-muted-foreground">{db.loans.length + (db.loanReqs?.length ?? 0) ? "Try clearing a filter." : "Create the first MFI loan to see it here."}</p>
            <Button asChild className="mt-3"><Link href="/loans/new"><Plus /> New MFI loan</Link></Button>
          </div>
        }
      />
    </>
  );
}
