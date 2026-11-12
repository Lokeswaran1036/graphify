"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import { dshow, num } from "@/lib/utils";
import { roleOf } from "@/lib/domain/savings";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { saveAttendance, cgtSessions, sessionMembers } from "../lib/cgt";
import type { CgtAttendance, CgtSession } from "../types";
import { RecordNotFound } from "./record-not-found";

export function CgtConductPage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const s = cgtSessions(db).find((x) => x.id === id);
  const g = s && db.groups.find((x) => x.id === s.groupId);
  if (!s || !g) return <RecordNotFound what="Session" href="/cgt/schedule" />;
  return <Conduct s={s} />;
}

interface Row {
  at: boolean;
  sc: string;
  rm: string;
}

function Conduct({ s }: { s: CgtSession }) {
  const db = useData();
  const router = useRouter();
  const g = db.groups.find((x) => x.id === s.groupId)!;
  const members = sessionMembers(db, g);
  const locked = s.status !== "Scheduled";
  const [rows, setRows] = React.useState<Record<string, Row>>(() =>
    Object.fromEntries(members.map((m) => {
      const a = s.att?.[m.id];
      return [m.id, { at: !!a?.at, sc: a?.sc == null ? "" : String(a.sc), rm: a?.rm ?? "" }];
    })),
  );
  const [trainerNotes, setTrainerNotes] = React.useState(s.trainerNotes ?? "");
  const patch = (id: string, p: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...p } }));
  const markAll = (at: boolean) => setRows((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { ...v, at }])));

  const save = () => {
    const att: Record<string, CgtAttendance> = {};
    for (const [id, r] of Object.entries(rows)) {
      if (r.sc !== "" && (num(r.sc) < 0 || num(r.sc) > 100)) return void toast.error("Score must be between 0 and 100");
      att[id] = { at: r.at, sc: r.sc === "" ? null : num(r.sc), rm: r.rm };
    }
    if (run(() => useDB.getState().update((d) => {
      saveAttendance(d, s.id, att, trainerNotes);
      return true;
    }))) {
      toast.success("Attendance captured. Now record the GRT result.");
      router.push(`/cgt/grt/${s.id}`);
    }
  };

  return (
    <>
      <PageHeader
        title={`CGT — ${g.name}`}
        backHref="/cgt/schedule"
        description={`${dshow(s.date)} · ${s.trainer || "No trainer"} · ${s.venue || "No venue"}`}
        meta={<StatusBadge status={s.status} />}
      />
      <Card>
        <CardHeader
          title={`Capture attendance — ${members.length} member${members.length === 1 ? "" : "s"}`}
          actions={
            !locked && (
              <>
                <Button variant="outline" size="sm" onClick={() => markAll(true)}>Mark all present</Button>
                <Button variant="outline" size="sm" onClick={() => markAll(false)}>Mark all absent</Button>
              </>
            )
          }
        />
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="tabular w-full min-w-[640px] text-sm">
              <thead>
                <tr className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">#</th>
                  <th className="px-3 py-2 font-semibold">Member</th>
                  <th className="px-3 py-2 font-semibold">Role</th>
                  <th className="px-3 py-2 font-semibold">Attended</th>
                  <th className="px-3 py-2 font-semibold">Score (0-100)</th>
                  <th className="px-3 py-2 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m, i) => {
                  const r = rows[m.id];
                  return (
                    <tr key={m.id} className="border-t border-border/60">
                      <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-2"><span className="font-medium">{m.name}</span> <span className="text-xs text-muted-foreground">{m.code}</span></td>
                      <td className="px-3 py-2">{roleOf(g, m.id)}</td>
                      <td className="px-3 py-2"><Checkbox checked={r.at} disabled={locked} onCheckedChange={(c) => patch(m.id, { at: c === true })} aria-label={`${m.name} attended`} /></td>
                      <td className="px-3 py-2"><Input type="number" min={0} max={100} className="h-8 w-24" value={r.sc} disabled={locked} onChange={(e) => patch(m.id, { sc: e.target.value })} aria-label={`Score for ${m.name}`} /></td>
                      <td className="px-3 py-2"><Input className="h-8" value={r.rm} disabled={locked} onChange={(e) => patch(m.id, { rm: e.target.value })} aria-label={`Remarks for ${m.name}`} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Field label="Trainer notes">
            <Textarea aria-label="Trainer notes" rows={3} value={trainerNotes} disabled={locked} onChange={(e) => setTrainerNotes(e.target.value)} />
          </Field>
          <div className="actions-row flex flex-wrap gap-2">
            {locked ? (
              <Button asChild><Link href={`/cgt/grt/${s.id}`}>Continue to GRT</Link></Button>
            ) : (
              <Button onClick={save}>Save attendance and continue to GRT</Button>
            )}
            <Button asChild variant="outline"><Link href="/cgt/schedule">{locked ? "Back" : "Cancel"}</Link></Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
