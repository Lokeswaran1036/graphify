"use client";

import * as React from "react";
import { ArrowRightLeft, Eye } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { memberName, staffName } from "@/lib/engine";
import { dshort } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Checkbox, CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { executeHandover, handoverCheck, handoverCount, handoverPick, handoverSets, type HandoverOptions, type HandoverRequest, type HandoverSets } from "../lib/handover";
import type { Handover } from "../lib/types";

const OPTION_LABELS: [keyof HandoverOptions, string][] = [
  ["groups", "MFI groups / centres"],
  ["loans", "MFI loans (active)"],
  ["gold", "Gold loans (active)"],
  ["targets", "Open collection targets"],
  ["deactivate", "Deactivate the leaving staff record"],
];

export function HandoverPage() {
  const db = useData();
  const confirm = useConfirm();
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [date, setDate] = React.useState(db.businessDate);
  const [notes, setNotes] = React.useState("");
  const [mode, setMode] = React.useState<"Bulk" | "Selective">("Bulk");
  const [options, setOptions] = React.useState<HandoverOptions>({ groups: true, loans: true, gold: true, targets: true, deactivate: true });
  const [pickGroups, setPickGroups] = React.useState<string[]>([]);
  const [pickLoans, setPickLoans] = React.useState<string[]>([]);
  const [preview, setPreview] = React.useState<HandoverSets | null>(null);

  const owned = from ? handoverSets(db, from) : null;
  const changeFrom = (id: string) => {
    setFrom(id);
    const s = id ? handoverSets(db, id) : null;
    setPickGroups(s?.groups.map((g) => g.id) ?? []);
    setPickLoans(s?.loans.map((l) => l.id) ?? []);
  };
  const request = (): HandoverRequest => ({ from, to, date, notes, mode, options, pickGroups, pickLoans });
  const toggle = (list: string[], set: (v: string[]) => void, id: string, on: boolean) => set(on ? [...list, id] : list.filter((x) => x !== id));
  const staffOptions = db.staff.map((s) => ({ value: s.id, label: s.active ? s.name : `${s.name} (inactive)` }));

  const check = () => {
    try {
      handoverCheck(db, from, to);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Select both staff members");
      return false;
    }
  };
  const showPreview = () => {
    if (check()) setPreview(handoverPick(db, request()));
  };
  const execute = async () => {
    if (!check()) return;
    const target = db.staff.find((s) => s.id === to);
    if (target && !target.active) return void toast.error("The receiving staff must be active");
    const n = handoverCount(handoverPick(db, request()));
    if (!n && !options.deactivate) return void toast.warning("Nothing to hand over");
    const ok = await confirm({
      title: "Execute handover?",
      description: `Move ${n} record(s) from ${staffName(db, from)} to ${staffName(db, to)}.${options.deactivate ? " The leaving staff will be deactivated." : ""}`,
      confirmLabel: "Execute",
    });
    if (!ok) return;
    if (run(() => useDB.getState().update((d) => executeHandover(d, request())), "Handover complete")) {
      changeFrom("");
      setTo("");
      setNotes("");
    }
  };

  const columns: Column<Handover>[] = [
    { id: "date", header: "Date", accessor: (r) => r.date, cell: (r) => dshort(r.date) },
    { id: "from", header: "From", accessor: (r) => staffName(db, r.from) },
    { id: "to", header: "To", accessor: (r) => staffName(db, r.to) },
    { id: "mode", header: "Mode", accessor: (r) => r.mode },
    { id: "sum", header: "Moved", accessor: (r) => r.sum },
    { id: "notes", header: "Notes", accessor: (r) => r.notes },
  ];
  const history = [...((db.handovers ?? []) as Handover[])].reverse();

  return (
    <>
      <PageHeader title="Staff handover" description="Permanently reassign groups, loans and targets when a staff member leaves." />
      <Card className="mb-4">
        <CardContent className="space-y-5 pt-5">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="From staff (leaving)" required><Select value={from} onValueChange={changeFrom} placeholder="Select" options={staffOptions} /></Field>
            <Field label="To staff (taking over)" required><Select value={to} onValueChange={setTo} placeholder="Select" options={staffOptions} /></Field>
            <Field label="Effective date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
          <Field label="Notes (optional)"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Resigned 30 Apr, last day 5 May" /></Field>
          <div>
            <p className="mb-2 text-[13px] font-medium">Mode</p>
            <Segmented value={mode} onChange={setMode} options={[{ value: "Bulk", label: "Bulk: move everything" }, { value: "Selective", label: "Selective: pick records" }]} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {OPTION_LABELS.map(([k, label]) => (
              <CheckboxField key={k} label={label} checked={options[k]} onCheckedChange={(v) => setOptions({ ...options, [k]: v === true })} />
            ))}
          </div>
          {mode === "Selective" && owned && (
            <div className="grid gap-4 md:grid-cols-2">
              <PickList title="Groups" items={owned.groups.map((g) => ({ id: g.id, label: g.name }))} picked={pickGroups} onToggle={(id, on) => toggle(pickGroups, setPickGroups, id, on)} />
              <PickList title="Active loans" items={owned.loans.map((l) => ({ id: l.id, label: `${l.no} · ${memberName(db, l.memberId)}` }))} picked={pickLoans} onToggle={(id, on) => toggle(pickLoans, setPickLoans, id, on)} />
            </div>
          )}
          <div className="actions-row flex flex-wrap gap-2">
            <Button variant="outline" onClick={showPreview}><Eye /> Preview counts</Button>
            <Button onClick={execute}><ArrowRightLeft /> Execute handover</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Recent handovers" />
        <CardContent>
          <DataTable columns={columns} rows={history} name="handovers" getRowId={(r) => r.id} empty={<EmptyState icon={ArrowRightLeft} title="No handovers yet" description="Completed handovers are listed here." />} />
        </CardContent>
      </Card>
      {preview && (
        <Dialog open onOpenChange={(o) => !o && setPreview(null)}>
          <DialogContent size="sm">
            <DialogHeader><DialogTitle>Preview</DialogTitle><DialogDescription>{staffName(db, from)} to {staffName(db, to)}</DialogDescription></DialogHeader>
            <DialogBody>
              <KV label="MFI groups / centres">{preview.groups.length}</KV>
              <KV label="Active MFI loans">{preview.loans.length}</KV>
              <KV label="Gold loans">{preview.gold.length}</KV>
              <KV label="Open collection targets">{preview.targets.length}</KV>
            </DialogBody>
            <DialogFooter><Button onClick={() => setPreview(null)}>OK</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function PickList({ title, items, picked, onToggle }: { title: string; items: { id: string; label: string }[]; picked: string[]; onToggle: (id: string, on: boolean) => void }) {
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="mb-2 text-sm font-medium">{title}</p>
      <div className="max-h-56 space-y-1.5 overflow-y-auto">
        {items.length === 0 && <p className="text-[13px] text-muted-foreground">None</p>}
        {items.map((i) => (
          <label key={i.id} className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={picked.includes(i.id)} onCheckedChange={(v) => onToggle(i.id, v === true)} aria-label={i.label} />
            {i.label}
          </label>
        ))}
      </div>
    </div>
  );
}
