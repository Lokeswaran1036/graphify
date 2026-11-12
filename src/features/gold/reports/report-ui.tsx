"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import type { Column } from "@/components/ui/data-table";
import type { DB } from "@/lib/types";
import { memberName } from "@/lib/engine";
import { dshort, inr } from "@/lib/utils";
import type { GoldLoan } from "../lib/types";
import { LoanLink, MemberLink } from "../registers/bits";

export interface Kpi { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "default" | "danger" | "success" | "warning" | "primary" }

/** Right-aligned rupee column. */
export function moneyCol<T>(id: string, header: string, f: (r: T) => number, bold = false): Column<T> {
  return { id, header, align: "right", accessor: f, exportValue: f, cell: (r) => (bold ? <b>{inr(f(r))}</b> : inr(f(r))) };
}
/** Right-aligned numeric column with custom text. */
export function numCol<T>(id: string, header: string, f: (r: T) => number, text: (r: T) => React.ReactNode = (r) => f(r)): Column<T> {
  return { id, header, align: "right", accessor: f, cell: (r) => text(r) };
}

export function KpiRow({ items }: { items: Kpi[] }) {
  return (
    <Grid cols={Math.min(6, Math.max(1, items.length)) as 1 | 2 | 3 | 4 | 5 | 6} className="mb-4">
      {items.map((k) => <StatCard key={k.label} label={k.label} value={k.value} sub={k.sub} tone={k.tone} />)}
    </Grid>
  );
}

export function ReportShell({ title, description, actions, filters, kpis, children }: { title: string; description?: string; actions?: React.ReactNode; filters?: React.ReactNode; kpis?: Kpi[]; children?: React.ReactNode }) {
  return (
    <>
      <PageHeader backHref="/gold/reports" title={title} description={description} actions={actions} />
      {filters}
      {kpis && <KpiRow items={kpis} />}
      {children}
    </>
  );
}

export interface Range { from: string; to: string }

/** From / To filter that only applies after the Filter button is pressed (same as the legacy reports). */
export function RangeBar({ value, onApply, extra }: { value: Range; onApply: (r: Range) => void; extra?: React.ReactNode }) {
  const [from, setFrom] = React.useState(value.from);
  const [to, setTo] = React.useState(value.to);
  const apply = () => {
    if (!from || !to) return void toast.error("Select both dates");
    if (from > to) return void toast.error("From date cannot be after To date");
    onApply({ from, to });
  };
  return (
    <Card className="mb-4 p-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); apply(); }}>
        <Field label="From" className="w-44"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To" className="w-44"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        {extra}
        <Button type="submit"><Search /> Filter</Button>
      </form>
    </Card>
  );
}

/** Loan number linking to the loan screen. */
export function loanCol<T>(f: (r: T) => GoldLoan | undefined, header = "Loan No"): Column<T> {
  return { id: "loan", header, accessor: (r) => f(r)?.no ?? "", cell: (r) => <LoanLink loan={f(r)} /> };
}
/** Member name linking to the member profile. */
export function memberCol<T>(db: DB, f: (r: T) => string | undefined): Column<T> {
  return { id: "member", header: "Member", accessor: (r) => memberName(db, f(r) ?? ""), cell: (r) => <MemberLink db={db} id={f(r)} /> };
}
/** Date column shown as 18-Jun-26, sorted and exported by ISO value. */
export function dateCol<T>(id: string, header: string, f: (r: T) => string | undefined): Column<T> {
  return { id, header, accessor: (r) => f(r) ?? "", exportValue: (r) => dshort(f(r)), cell: (r) => dshort(f(r)) };
}
