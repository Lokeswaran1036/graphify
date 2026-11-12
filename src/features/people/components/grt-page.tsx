"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import { Alert } from "@/components/ui/feedback";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { attendanceCount, cgtSessions, recordGrt } from "../lib/cgt";
import type { CgtSession } from "../types";
import { RecordNotFound } from "./record-not-found";

export function GrtPage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const s = cgtSessions(db).find((x) => x.id === id);
  if (!s || !db.groups.some((g) => g.id === s.groupId)) return <RecordNotFound what="Session" href="/cgt/schedule" />;
  if (s.status === "Scheduled")
    return (
      <>
        <PageHeader title="Group Recognition Test" backHref="/cgt/schedule" />
        <Alert tone="info" title="Record attendance first">
          The CGT session must be conducted before a GRT result can be recorded. <Link href={`/cgt/conduct/${s.id}`} className="font-medium underline">Go to attendance</Link>
        </Alert>
      </>
    );
  return <Grt s={s} />;
}

function Grt({ s }: { s: CgtSession }) {
  const db = useData();
  const router = useRouter();
  const g = db.groups.find((x) => x.id === s.groupId)!;
  const done = s.status === "Passed" || s.status === "Failed";
  const r = s.grt;
  const [result, setResult] = React.useState<string>(r?.result ?? "PASS");
  const [date, setDate] = React.useState(r?.date ?? db.businessDate);
  const [by, setBy] = React.useState(r?.by ?? "");
  const [pn, setPn] = React.useState(r?.pn ?? "");
  const [rm, setRm] = React.useState(r?.rm ?? "");
  const attended = attendanceCount(s);
  const total = Object.keys(s.att ?? {}).length;

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (done) return;
    const res = run(() => useDB.getState().update((d) => recordGrt(d, s.id, { result: result as "PASS" | "FAIL", date, by, pn, rm })));
    if (!res) return;
    if (res === "Passed") toast.success("GRT passed – group cleared for loans");
    else toast.warning("GRT failed – schedule a new CGT session");
    router.push("/cgt/register");
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        title={`GRT — ${g.name}`}
        backHref="/cgt/register"
        description={`CGT conducted · ${attended} of ${total} attended`}
        meta={<StatusBadge status={s.status} />}
        actions={<Button asChild variant="outline"><Link href={`/cgt/conduct/${s.id}`}><Pencil /> {done ? "View attendance" : "Edit attendance"}</Link></Button>}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader title="Result" />
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Result" required>
                <Select aria-label="Result" value={result} onValueChange={setResult} disabled={done} options={[{ value: "PASS", label: "PASS — Group cleared" }, { value: "FAIL", label: "FAIL — Re-schedule CGT" }]} />
              </Field>
              <Field label="Date">
                <Input aria-label="Date" type="date" value={date} max={db.businessDate} disabled={done} onChange={(e) => setDate(e.target.value)} />
              </Field>
            </div>
            <Field label="Conducted by">
              <Input aria-label="Conducted by" value={by} disabled={done} onChange={(e) => setBy(e.target.value)} placeholder="Officer name / designation" />
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Notes" />
          <CardContent className="space-y-4">
            <Field label="Pass criteria notes">
              <Textarea aria-label="Pass criteria notes" rows={3} value={pn} disabled={done} onChange={(e) => setPn(e.target.value)} placeholder="What was tested; scoring rubric; group readiness criteria" />
            </Field>
            <Field label="Remarks">
              <Textarea aria-label="Remarks" rows={2} value={rm} disabled={done} onChange={(e) => setRm(e.target.value)} />
            </Field>
          </CardContent>
        </Card>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!done && <Button type="submit">Save GRT result</Button>}
        <Button asChild variant="outline"><Link href="/cgt/register">View register</Link></Button>
        <p className="text-[13px] text-muted-foreground">A pass unlocks loan disbursement to this group. A fail requires a new CGT session.</p>
      </div>
    </form>
  );
}
