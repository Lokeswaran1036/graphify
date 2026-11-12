"use client";

import * as React from "react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { memberOf } from "@/lib/engine";
import { useData, useDB } from "@/lib/store";
import { inr, num } from "@/lib/utils";
import type { Group, Member } from "@/lib/types";
import { memberDue } from "@/lib/domain/savings";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { recordMeeting, type MeetingRowInput } from "../lib/groups";

export function RecordMeetingDialog({ group, open, onClose }: { group: Group; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="xl">{open && <MeetingForm group={group} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function MeetingForm({ group, onClose }: { group: Group; onClose: () => void }) {
  const db = useData();
  const members = group.memberIds.map((id) => memberOf(db, id)).filter((m): m is Member => !!m);
  const accounts = db.accounts.filter((a) => a.active);
  const [date, setDate] = React.useState(db.businessDate);
  const [status, setStatus] = React.useState("Held");
  const [accountId, setAccountId] = React.useState(accounts.find((a) => a.kind === "Cash")?.id ?? "");
  const [notes, setNotes] = React.useState("");
  const dueOn = (id: string, on: string) => (/^\d{4}-\d{2}-\d{2}$/.test(on) ? memberDue(db, group, id, on) : 0);
  const [rows, setRows] = React.useState<Record<string, MeetingRowInput>>(() =>
    Object.fromEntries(members.map((m) => [m.id, { memberId: m.id, present: true, emi: String(dueOn(m.id, db.businessDate)), savings: "0" }])),
  );

  const patch = (id: string, p: Partial<MeetingRowInput>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...p } }));
  const changeDate = (d: string) => {
    setDate(d);
    setRows((r) => Object.fromEntries(members.map((m) => [m.id, { ...r[m.id], emi: String(dueOn(m.id, d)) }])));
  };

  const save = () => {
    const res = run(() => useDB.getState().update((d) => ({ ...recordMeeting(d, group.id, { date, status, accountId, notes, rows: Object.values(rows) }) })));
    if (!res) return;
    toast.success(`Meeting saved · EMI ${inr(res.emi)} · savings ${inr(res.savings)}`);
    onClose();
  };

  const held = status === "Held";
  const total = held ? Object.values(rows).reduce((a, r) => a + (r.present ? num(r.emi) + num(r.savings) : 0), 0) : 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Record meeting</DialogTitle>
        <DialogDescription>{group.name} · EMIs go through the loan ledger, savings are posted to the passbooks.</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date" required>
            <Input aria-label="Date" type="date" value={date} max={db.businessDate} onChange={(e) => changeDate(e.target.value)} />
          </Field>
          <Field label="Status">
            <Select aria-label="Status" value={status} onValueChange={setStatus} options={["Held", "Cancelled"].map((x) => ({ value: x, label: x }))} />
          </Field>
          <Field label="Cash / bank account">
            <Select aria-label="Cash / bank account" value={accountId} onValueChange={setAccountId} placeholder="Select account" options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="tabular w-full min-w-[560px] text-sm">
            <thead>
              <tr className="bg-muted/60 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-semibold">Present</th>
                <th className="px-3 py-2 font-semibold">Member</th>
                <th className="px-3 py-2 text-right font-semibold">EMI due</th>
                <th className="px-3 py-2 font-semibold">EMI paid</th>
                <th className="px-3 py-2 font-semibold">Savings</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const r = rows[m.id];
                return (
                  <tr key={m.id} className="border-t border-border/60">
                    <td className="px-3 py-2">
                      <Checkbox checked={r.present} onCheckedChange={(c) => patch(m.id, { present: c === true })} aria-label={`${m.name} present`} disabled={!held} />
                    </td>
                    <td className="px-3 py-2 font-medium">{m.name}</td>
                    <td className="px-3 py-2 text-right">{inr(dueOn(m.id, date))}</td>
                    <td className="px-3 py-2">
                      <Input type="number" min={0} className="h-8 w-28" value={r.emi} onChange={(e) => patch(m.id, { emi: e.target.value })} disabled={!held || !r.present} aria-label={`EMI paid by ${m.name}`} />
                    </td>
                    <td className="px-3 py-2">
                      <Input type="number" min={0} className="h-8 w-24" value={r.savings} onChange={(e) => patch(m.id, { savings: e.target.value })} disabled={!held || !r.present} aria-label={`Savings from ${m.name}`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Field label="Notes">
          <Textarea aria-label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <span className="tabular mr-auto text-sm text-muted-foreground">Total to receive <b className="text-foreground">{inr(total)}</b></span>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={save}>Save meeting</Button>
      </DialogFooter>
    </>
  );
}
