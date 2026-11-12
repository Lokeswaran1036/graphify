"use client";

import * as React from "react";
import { CalendarClock, Trash2 } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { activeLoans, staffName } from "@/lib/engine";
import { submitForm } from "@/lib/domain/form-errors";
import { dshow } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { addCoverage, coverageOn, removeCoverage } from "../lib/handover";
import type { CoverageRow } from "../lib/types";

export function CoveragePage() {
  const db = useData();
  const [date, setDate] = React.useState(db.businessDate);
  const [absent, setAbsent] = React.useState("");
  const [cover, setCover] = React.useState("");
  const [reason, setReason] = React.useState("");

  const day = date || db.businessDate;
  const rows = coverageOn(db, day);
  const staffOptions = db.staff.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (addCoverage(d, day, absent, cover, reason.trim()), true)), () => undefined, "Coverage recorded");
    if (ok) {
      setAbsent("");
      setCover("");
      setReason("");
    }
  };

  const columns: Column<CoverageRow>[] = [
    { id: "absent", header: "Absent staff", accessor: (r) => staffName(db, r.absent) },
    { id: "cover", header: "Covering staff", accessor: (r) => staffName(db, r.cover) },
    { id: "loans", header: "Loans covered", align: "center", accessor: (r) => activeLoans(db).filter((l) => l.agentId === r.absent).length },
    { id: "reason", header: "Reason", accessor: (r) => r.reason },
    {
      id: "x", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) => <Button size="sm" variant="ghost" onClick={() => run(() => useDB.getState().update((d) => removeCoverage(d, r.id)), "Coverage removed")}><Trash2 className="text-danger" /> Remove</Button>,
    },
  ];

  return (
    <>
      <PageHeader
        title="Daily coverage"
        description="Single-day stand-in for absent staff. Covering staff see the absent staff's loans on collection entry."
        actions={<Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" aria-label="Date" />}
      />
      <Card className="mb-4">
        <CardHeader title="Mark coverage" description={dshow(day)} />
        <CardContent>
          <form onSubmit={submit} noValidate className="grid gap-4 md:grid-cols-2">
            <Field label="Absent staff" required><Select value={absent} onValueChange={setAbsent} placeholder="Select" options={staffOptions} /></Field>
            <Field label="Covering staff" required hint="Handles the absent staff's work today"><Select value={cover} onValueChange={setCover} placeholder="Select" options={staffOptions} /></Field>
            <Field label="Reason (optional)" className="md:col-span-2"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Sick leave, family function" /></Field>
            <div className="md:col-span-2"><Button type="submit">Record coverage</Button></div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title={`Coverage on ${dshow(day)}`} description={`${rows.length} row(s)`} />
        <CardContent>
          {rows.length === 0 ? (
            <EmptyState icon={CalendarClock} title="No coverage recorded for this date" description="Use the form above when a staff member is absent." />
          ) : (
            <DataTable columns={columns} rows={rows} name="coverage" searchable={false} getRowId={(r) => r.id} />
          )}
        </CardContent>
      </Card>
    </>
  );
}
