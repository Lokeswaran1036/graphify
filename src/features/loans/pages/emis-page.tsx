"use client";

import { CalendarX2 } from "lucide-react";
import type { ScheduleRow } from "@/lib/types";
import { useData, useDB } from "@/lib/store";
import { instDone, loanStats, memberName } from "@/lib/engine";
import { dshow, inr } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";

export function EmisPage() {
  const db = useData();
  const savedId = db.nav?.emiLoan as string | undefined;
  const loan = db.loans.find((l) => l.id === savedId) ?? db.loans[0];
  const pick = (id: string) => useDB.getState().update((d) => { (d.nav ??= {}).emiLoan = id; });
  const today = db.businessDate;
  const s = loan ? loanStats(db, loan) : null;
  const status = (r: ScheduleRow) => (instDone(r) ? "Paid" : r.due < today ? "Overdue" : "Pending");

  const columns: Column<ScheduleRow>[] = [
    { id: "n", header: "#", accessor: (r) => r.n },
    { id: "due", header: "Due", accessor: (r) => r.due, cell: (r) => dshow(r.due) },
    { id: "p", header: "Principal", align: "right", accessor: (r) => r.principal, cell: (r) => inr(r.principal) },
    { id: "i", header: "Interest", align: "right", accessor: (r) => r.interest, cell: (r) => inr(r.interest) },
    { id: "t", header: "Total", align: "right", accessor: (r) => r.total, cell: (r) => <b>{inr(r.total)}</b> },
    { id: "s", header: "Status", accessor: status, cell: (r) => { const st = status(r); return <Badge tone={st === "Paid" ? "success" : st === "Overdue" ? "danger" : "neutral"} dot>{st}</Badge>; } },
  ];

  return (
    <>
      <PageHeader title="EMI schedules" description="Repayment schedule of any disbursed loan." />
      {!loan || !s ? (
        <Card><EmptyState icon={CalendarX2} title="No loans yet" description="Once a loan is disbursed, its EMI schedule can be viewed here." /></Card>
      ) : (
        <>
          <Card className="mb-5">
            <CardContent className="pt-4">
              <Field label="Loan" className="max-w-lg">
                <Select value={loan.id} onValueChange={pick} aria-label="Loan" options={db.loans.map((l) => ({ value: l.id, label: `${l.no} — ${memberName(db, l.memberId)}` }))} />
              </Field>
            </CardContent>
          </Card>
          <Grid cols={4} className="mb-5">
            <StatCard label="EMI" value={inr(loan.emi)} sub={`${loan.tenure} ${loan.freq.toLowerCase()} instalments`} />
            <StatCard label="Outstanding" tone="primary" value={inr(s.out)} />
            <StatCard label="EMIs paid" value={`${s.paidCnt} / ${s.total}`} />
            <StatCard label="Overdue" tone={s.overdue ? "danger" : "default"} value={inr(s.overdue)} sub={`${s.overdueCnt} instalments`} />
          </Grid>
          <DataTable
            name={`${loan.no}-schedule`}
            columns={columns}
            rows={loan.schedule}
            pageSize={50}
            getRowId={(r) => String(r.n)}
            rowClassName={(r) => (status(r) === "Overdue" ? "bg-danger-soft/40" : undefined)}
          />
        </>
      )}
    </>
  );
}
