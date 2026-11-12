"use client";

import * as React from "react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { cn, dshow, MONTHS } from "@/lib/utils";
import type { Staff } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { ATT_CODE, ATT_STATUSES, WEEKDAYS, cellOf, clearAttendance, daysInMonth, markAttendance, saveWeeklyOff, type Cell } from "../lib/attendance";

const CELL_TONE: Record<string, string> = {
  Present: "bg-success-soft text-success",
  Absent: "bg-danger-soft text-danger",
  HalfDay: "bg-warning-soft text-warning",
  Leave: "bg-primary-soft text-primary",
  Holiday: "bg-info-soft text-info",
  WO: "bg-secondary text-muted-foreground",
  "": "border border-dashed border-border text-transparent hover:bg-muted",
};

export function AttendancePage() {
  const db = useData();
  const today = db.businessDate;
  const [branch, setBranch] = React.useState("");
  const [month, setMonth] = React.useState(+today.slice(5, 7));
  const [year, setYear] = React.useState(today.slice(0, 4));
  const [marking, setMarking] = React.useState<{ staff: Staff; cell: Cell } | null>(null);
  const [off, setOff] = React.useState<number[]>(db.weeklyOff);

  const y = Math.trunc(+year);
  const validYear = y >= 2000 && y <= 2100;
  const dim = validYear ? daysInMonth(y, month) : 0;
  const ms = `${year}-${String(month).padStart(2, "0")}`;
  const days = Array.from({ length: dim }, (_, i) => i + 1);
  const staff = db.staff.filter((s) => s.active && (!branch || s.branchId === branch));
  const rows = staff.map((s) => {
    const cells = days.map((d) => cellOf(db, s.id, `${ms}-${String(d).padStart(2, "0")}`));
    const cnt = (st: string) => cells.filter((c) => c.status === st).length;
    return { s, cells, P: cnt("Present"), A: cnt("Absent"), H: cnt("HalfDay"), L: cnt("Leave") };
  });
  const offDirty = off.slice().sort().join() !== db.weeklyOff.slice().sort().join();

  return (
    <>
      <PageHeader
        title="Attendance"
        description={`Staff attendance for ${MONTHS[month - 1]} ${year}. Click a cell to mark or change a day.`}
        actions={
          <>
            <Select value={branch} onValueChange={setBranch} placeholder="All branches" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} className="w-52" aria-label="Filter by branch" />
            <Select value={String(month)} onValueChange={(v) => setMonth(+v)} options={MONTHS.map((m, i) => ({ value: i + 1, label: m }))} className="w-24" aria-label="Month" />
            <Input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="w-24" aria-label="Year" />
          </>
        }
      />

      <Card className="mb-4">
        <CardHeader title="Weekly off days" description="Selected days show as WO for all staff, so they need no marking." />
        <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {WEEKDAYS.map((w, i) => (
            <CheckboxField key={w} label={w} checked={off.includes(i)} onCheckedChange={(v) => setOff(v === true ? [...off, i] : off.filter((x) => x !== i))} />
          ))}
          <Button size="sm" disabled={!offDirty} onClick={() => run(() => useDB.getState().update((d) => saveWeeklyOff(d, off)), "Weekly off saved")}>Save</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title={`${MONTHS[month - 1]} ${year}`}
          description={`${staff.length} active staff`}
          actions={
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Badge tone="success">P Present</Badge><Badge tone="danger">A Absent</Badge><Badge tone="warning">H Half day</Badge>
              <Badge tone="primary">L Leave</Badge><Badge tone="info">HO Holiday</Badge><Badge>WO Weekly off</Badge>
            </div>
          }
        />
        <CardContent>
          {!validYear ? (
            <EmptyState title="Enter a valid year" description="Use a year between 2000 and 2100." />
          ) : rows.length === 0 ? (
            <EmptyState title="No staff to show" description="Add active staff or change the branch filter." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="tabular w-full border-separate border-spacing-0 text-xs">
                <thead>
                  <tr className="bg-muted/60">
                    <th className="sticky left-0 z-10 min-w-36 bg-muted px-3 py-2 text-left text-[13px] font-medium">Staff</th>
                    {days.map((d) => <th key={d} scope="col" className="px-0.5 py-2 text-center font-medium text-muted-foreground">{d}</th>)}
                    {["P", "A", "H", "L"].map((h) => <th key={h} scope="col" className="px-2 py-2 text-center font-semibold">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.s.id}>
                      <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-t border-border bg-card px-3 py-1.5 text-left text-[13px] font-medium">{r.s.name}</th>
                      {r.cells.map((c) => (
                        <td key={c.date} className="border-t border-border px-px py-1 text-center">
                          <button
                            type="button"
                            onClick={() => (c.date > today ? toast.error("Cannot mark attendance for a future date") : setMarking({ staff: r.s, cell: c }))}
                            aria-label={`${r.s.name}, ${dshow(c.date)}: ${c.status === "WO" ? "Weekly off" : c.status || "Not marked"}`}
                            title={c.status || "Not marked"}
                            className={cn("grid size-7 place-items-center rounded-md text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40", CELL_TONE[c.status], c.date > today && "opacity-40")}
                          >
                            {c.status ? ATT_CODE[c.status] : "-"}
                          </button>
                        </td>
                      ))}
                      <td className="border-t border-border px-2 text-center font-semibold text-success">{r.P}</td>
                      <td className="border-t border-border px-2 text-center font-semibold text-danger">{r.A}</td>
                      <td className="border-t border-border px-2 text-center">{r.H}</td>
                      <td className="border-t border-border px-2 text-center">{r.L}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      {marking && <MarkDialog staff={marking.staff} cell={marking.cell} onClose={() => setMarking(null)} />}
    </>
  );
}

function MarkDialog({ staff, cell, onClose }: { staff: Staff; cell: Cell; onClose: () => void }) {
  const cur = cell.att;
  const [f, setF] = React.useState({ status: cur?.status ?? "Present", in: cur?.in ?? "", out: cur?.out ?? "", remarks: cur?.remarks ?? "" });
  const [error, setError] = React.useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (f.in && f.out && f.out <= f.in) return setError("Out time must be after in time");
    if (run(() => useDB.getState().update((d) => (markAttendance(d, staff.id, cell.date, f), true)), "Attendance saved")) onClose();
  };
  const clear = () => {
    useDB.getState().update((d) => clearAttendance(d, staff.id, cell.date));
    toast.success("Attendance cleared");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={save} noValidate className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Mark attendance</DialogTitle>
            <DialogDescription>{staff.name} · {dshow(cell.date)}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Status" className="sm:col-span-2">
              <Select aria-label="Status" value={f.status} onChange={set("status")} options={ATT_STATUSES.map((s) => ({ value: s, label: s }))} />
            </Field>
            <Field label="In time"><Input aria-label="In time" type="time" value={f.in} onChange={set("in")} /></Field>
            <Field label="Out time" error={error}><Input aria-label="Out time" type="time" value={f.out} onChange={(e) => { set("out")(e); setError(""); }} aria-invalid={!!error} /></Field>
            <Field label="Remarks" className="sm:col-span-2"><Input aria-label="Remarks" value={f.remarks} onChange={set("remarks")} /></Field>
          </DialogBody>
          <DialogFooter>
            {cur && <Button type="button" variant="ghost" className="mr-auto text-danger" onClick={clear}>Clear</Button>}
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
