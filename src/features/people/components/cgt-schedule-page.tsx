"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarPlus, ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { groupName } from "@/lib/engine";
import { useData, useDB } from "@/lib/store";
import { dshort } from "@/lib/utils";
import type { Group } from "@/lib/types";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { cancelSession, cgtSessions, cgtStatusOf, scheduleSession } from "../lib/cgt";
import type { CgtSession } from "../types";

export function CgtSchedulePage() {
  const db = useData();
  const confirm = useConfirm();
  const activeGroups = db.groups.filter((g) => g.status === "Active");
  const open = cgtSessions(db).filter((s) => s.status === "Scheduled" || s.status === "Conducted").sort((a, b) => a.date.localeCompare(b.date));
  const [groupId, setGroupId] = React.useState("");
  const [date, setDate] = React.useState(db.businessDate);
  const [trainer, setTrainer] = React.useState("");
  const [venue, setVenue] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [errors, setErrors] = React.useState<{ group?: string; date?: string }>({});

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!groupId || !date) {
      setErrors({ group: groupId ? undefined : "Select the group", date: date ? undefined : "Pick the scheduled date" });
      return;
    }
    setErrors({});
    const s = run(() => useDB.getState().update((d) => ({ ...scheduleSession(d, { groupId, date, trainer, venue, notes }) })));
    if (!s) return;
    toast.success(`CGT session ${s.no} scheduled`);
    setGroupId("");
    setTrainer("");
    setVenue("");
    setNotes("");
  };

  const cancel = async (s: CgtSession) => {
    if (!(await confirm({ title: "Cancel this session?", description: `${groupName(db, s.groupId)} · ${dshort(s.date)}`, confirmLabel: "Cancel session", cancelLabel: "Keep", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => {
      cancelSession(d, s.id);
      return true;
    }), "Session cancelled");
  };

  const upcoming: Column<CgtSession>[] = [
    { id: "date", header: "Date", accessor: (s) => s.date, cell: (s) => dshort(s.date) },
    { id: "group", header: "Group", accessor: (s) => groupName(db, s.groupId) },
    { id: "trainer", header: "Trainer", accessor: (s) => s.trainer },
    { id: "status", header: "Status", accessor: (s) => s.status, cell: (s) => <StatusBadge status={s.status} /> },
    {
      id: "actions",
      header: "Actions",
      noExport: true,
      align: "right",
      cell: (s) =>
        s.status === "Scheduled" ? (
          <div className="flex justify-end gap-1.5">
            <Button asChild size="sm"><Link href={`/cgt/conduct/${s.id}`}>Conduct</Link></Button>
            <Button variant="outline" size="sm" onClick={() => void cancel(s)}>Cancel</Button>
          </div>
        ) : (
          <Button asChild size="sm"><Link href={`/cgt/grt/${s.id}`}>Record GRT</Link></Button>
        ),
    },
  ];

  const pending = activeGroups.filter((g) => !g.cgtDone);
  const pendingCols: Column<Group>[] = [
    { id: "code", header: "Code", accessor: (g) => g.code },
    { id: "name", header: "Group", accessor: (g) => g.name, cell: (g) => <Link href={`/groups/${g.id}`} className="font-medium text-primary hover:underline">{g.name}</Link> },
    { id: "members", header: "Members", accessor: (g) => g.memberIds.length, align: "right" },
    { id: "status", header: "Status", accessor: (g) => cgtStatusOf(db, g).label, cell: (g) => <Badge tone={cgtStatusOf(db, g).tone} dot>{cgtStatusOf(db, g).label}</Badge> },
  ];

  return (
    <>
      <PageHeader
        title="CGT schedule"
        description="Compulsory Group Training. Disbursement to a group is blocked until it passes GRT."
        actions={<Button asChild variant="outline"><Link href="/cgt/register"><ClipboardCheck /> Register</Link></Button>}
      />
      {!db.policy.cgt && (
        <Alert tone="warning" title="CGT is not enforced" className="mb-4">
          The CGT policy is switched off, so groups can receive loans without passing GRT. <Link href="/policy" className="font-medium underline">Review policy</Link>
        </Alert>
      )}
      <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Schedule a CGT session" />
          <CardContent>
            <form onSubmit={submit} noValidate className="space-y-4">
              <Field label="Group" required error={errors.group}>
                <Select aria-label="Group"
                  value={groupId}
                  onValueChange={setGroupId}
                  placeholder="Select group"
                  options={activeGroups.map((g) => ({ value: g.id, label: `${g.code} — ${g.name} (${g.memberIds.length} members · ${cgtStatusOf(db, g).label})` }))}
                  aria-invalid={!!errors.group}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Scheduled date" required error={errors.date}>
                  <Input aria-label="Scheduled date" type="date" value={date} min={db.businessDate} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} />
                </Field>
                <Field label="Trainer">
                  <Input aria-label="Trainer" value={trainer} onChange={(e) => setTrainer(e.target.value)} placeholder="Trainer name" />
                </Field>
              </div>
              <Field label="Venue">
                <Input aria-label="Venue" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Branch / village hall / centre" />
              </Field>
              <Field label="Notes">
                <Textarea aria-label="Notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Topics, syllabus references, etc." />
              </Field>
              <Button type="submit"><CalendarPlus /> Schedule session</Button>
            </form>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader title="Open sessions" description="Scheduled sessions and conducted sessions awaiting a GRT result." />
          <CardContent>
            <DataTable compact rows={open} columns={upcoming} getRowId={(s) => s.id} empty={<EmptyState icon={CalendarPlus} title="No open sessions" description="Schedule a session for a group to start CGT." />} />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader title="Groups requiring CGT / GRT" />
        <CardContent>
          <DataTable name="groups-requiring-cgt" rows={pending} columns={pendingCols} getRowId={(g) => g.id} empty={<EmptyState title="All active groups have passed GRT" />} />
        </CardContent>
      </Card>
    </>
  );
}
