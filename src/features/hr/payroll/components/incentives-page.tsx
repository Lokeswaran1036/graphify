"use client";

import * as React from "react";
import Link from "next/link";
import { Calculator, Eye, FileDown, Settings, Trophy } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { branchName } from "@/lib/engine";
import { csvCell, download, inr, inr2, monthLabel } from "@/lib/utils";
import type { Staff } from "@/lib/types";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, KV } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { calculateIncentive, incCalc, incKey } from "../lib/incentive";
import { hrMonth } from "../lib/payroll";
import type { IncentiveResult } from "../lib/types";
import { toast } from "sonner";

interface Row {
  s: Staff;
  saved?: IncentiveResult;
  live: IncentiveResult;
}

export function IncentivesPage() {
  const db = useData();
  const [ms, setMs] = React.useState(hrMonth(db));
  const [detail, setDetail] = React.useState<Row | null>(null);
  const month = ms || hrMonth(db);

  const rows: Row[] = db.staff.filter((s) => s.active).map((s) => ({ s, saved: db.incCalc?.[incKey(s.id, month)], live: incCalc(db, s, month) }));

  const calculate = (r: Row) => {
    const res = run(() => useDB.getState().update((d) => calculateIncentive(d, r.s.id, month)));
    if (res) toast.success(`Incentive calculated for ${r.s.name}: ${inr2(res.total)}`);
  };
  const report = () =>
    download(
      `incentives-${month}.csv`,
      [["Staff", "Disbursed", "Principal collected", "Interest collected", "Incentive", "Penalty", "Net"], ...rows.map((r) => [r.s.name, r.live.disb, r.live.pc, r.live.ic, r.live.a + r.live.b + r.live.c, r.live.pen, r.live.total])]
        .map((x) => x.map(csvCell).join(","))
        .join("\n"),
    );

  const columns: Column<Row>[] = [
    { id: "name", header: "Staff", accessor: (r) => r.s.name, cell: (r) => <span className="font-medium">{r.s.name}</span> },
    { id: "branch", header: "Branch", accessor: (r) => branchName(db, r.s.branchId) },
    { id: "loans", header: "Loans", align: "center", accessor: (r) => r.live.loans },
    { id: "disb", header: "Disbursed", align: "right", accessor: (r) => r.live.disb, cell: (r) => inr(r.live.disb) },
    { id: "pc", header: "Principal collected", align: "right", accessor: (r) => r.live.pc, cell: (r) => inr(r.live.pc) },
    { id: "ic", header: "Interest collected", align: "right", accessor: (r) => r.live.ic, cell: (r) => inr(r.live.ic) },
    {
      id: "total", header: "Total incentive", align: "right", accessor: (r) => r.saved?.total ?? null,
      cell: (r) => (r.saved ? <b className="text-success">{inr2(r.saved.total)}</b> : <span className="text-muted-foreground">not calculated</span>),
    },
    {
      id: "actions", header: "Action", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => setDetail(r)}><Eye /> Detail</Button>
          <Button size="sm" onClick={() => calculate(r)}><Calculator /> Calculate</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Staff performance and incentives"
        description={`Monthly disbursement and collection of each staff member, with the incentive payable for ${monthLabel(month)}.`}
        actions={
          <>
            <Input type="month" value={ms} onChange={(e) => setMs(e.target.value)} className="w-40" aria-label="Month" />
            <Button variant="outline" asChild><Link href="/incentive"><Settings /> Rules</Link></Button>
            <Button variant="outline" onClick={report}><FileDown /> Report</Button>
          </>
        }
      />
      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={columns}
            rows={rows}
            name={`incentives-${month}`}
            getRowId={(r) => r.s.id}
            empty={<EmptyState icon={Trophy} title="No active staff" description="Add staff to see their performance and incentives." action={<Button asChild><Link href="/staff">Go to staff</Link></Button>} />}
          />
        </CardContent>
      </Card>
      {detail && <DetailDialog row={detail} month={month} onClose={() => setDetail(null)} />}
    </>
  );
}

function DetailDialog({ row, month, onClose }: { row: Row; month: string; onClose: () => void }) {
  const { incentive } = useData();
  const c = row.saved ?? row.live;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Incentive detail · {row.s.name}</DialogTitle>
          <DialogDescription>{monthLabel(month)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-1">
          {!row.saved && <Alert tone="info" className="mb-2">Not saved yet. Click Calculate to store this result.</Alert>}
          <KV label={`Disbursed (${c.loans} loans)`}><b>{inr2(c.disb)}</b></KV>
          <KV label="Principal collected"><b>{inr2(c.pc)}</b></KV>
          <KV label="Interest collected"><b>{inr2(c.ic)}</b></KV>
          <hr className="my-2 border-border" />
          <KV label="Disbursement incentive"><b>{inr2(c.a)}</b></KV>
          <KV label="Collection incentive"><b>{inr2(c.b)}</b></KV>
          <KV label="Interest incentive"><b>{inr2(c.c)}</b></KV>
          <KV label={`Penalty (${c.od} overdue loans × ${inr(incentive.penalty)})`}><b className="text-danger">−{inr2(c.pen)}</b></KV>
          <div className="mt-2 flex items-center justify-between border-t border-border pt-3 text-sm"><b>Total payable</b><b className="text-success">{inr2(c.total)}</b></div>
          {!c.q && <Alert tone="warning" className="mt-3">Not qualified: disbursement is below the minimum {inr(incentive.minDisb)} or the staff is outside the configured branch.</Alert>}
        </DialogBody>
        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
