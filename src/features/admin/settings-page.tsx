"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Database, FileText, Target } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { dshow, weekday } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { Grid, PageHeader } from "@/components/ui/page";
import { GOAL_FIELDS, rollBusinessDate, saveGoals, setAutoBusinessDate, type GoalKey } from "./lib";
import { autoBusinessDate } from "@/lib/domain/business-date";

export function SettingsPage() {
  const db = useData();
  const confirm = useConfirm();
  const [goalsOpen, setGoalsOpen] = React.useState(false);

  const autoDate = autoBusinessDate(db);
  const setAuto = (on: boolean) => run(() => useDB.getState().update((d) => setAutoBusinessDate(d, on)), on ? "Business date now follows today automatically" : "Business date is now managed manually");
  const roll = (days: number) => {
    const d = run(() => useDB.getState().update((x) => rollBusinessDate(x, days)));
    if (d) toast.success("Business date is now " + dshow(d));
  };
  const rollBack = async () => {
    if (await confirm({ title: "Roll back the business date?", description: "The business date moves back one day and every screen follows it.", confirmLabel: "Roll back" })) roll(-1);
  };
  const reset = async () => {
    if (await confirm({ title: "Reset all data?", description: "Everything you entered will be lost and the demo data set is restored.", confirmLabel: "Reset", tone: "danger" })) {
      useDB.getState().reset();
      toast.success("Demo data restored");
    }
  };

  return (
    <>
      <PageHeader title="System Settings" description="Business date, monthly goals, accounting policy and data." />

      <Card className="mb-4">
        <CardHeader title="Business date" description={autoDate ? "Drives collections, cash book, overdue and the dashboard. It follows today's date automatically." : "Drives collections, cash book, overdue and the dashboard. Roll over at the end of the day."} />
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Current business date</p>
            <p className="text-2xl font-semibold tracking-tight text-warning" data-testid="business-date">
              {dshow(db.businessDate)} <span className="text-sm font-normal text-muted-foreground">({weekday(db.businessDate)})</span>
            </p>
          </div>
          {autoDate ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-success-soft px-3 py-1.5 text-[13px] font-medium text-success"><span className="live-dot size-1.5 rounded-full bg-success" /> Automatic: follows today</span>
              <Button variant="outline" onClick={() => setAuto(false)}>Set manually</Button>
            </div>
          ) : (
            <div className="actions-row flex flex-wrap gap-2">
              <Button variant="outline" onClick={rollBack}><ChevronLeft /> Roll back a day</Button>
              <Button onClick={() => roll(1)}>Roll over to tomorrow <ChevronRight /></Button>
              <Button variant="outline" onClick={() => setAuto(true)}>Follow today automatically</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Grid cols={3}>
        <Card>
          <CardHeader title="Monthly goals" />
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">Targets measured on the Executive dashboard: disbursement, collection, new customers, PAR and margin.</p>
            <Button variant="outline" onClick={() => setGoalsOpen(true)}><Target /> Edit goals…</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Accounting policy" />
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">CGT / GRT rule, loan void, Sunday EMI dates, and how insurance and GST on fees are booked.</p>
            <Button asChild variant="outline"><Link href="/policy"><FileText /> Open accounting policy</Link></Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Data" />
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">Restore the demo data set. Everything you have entered will be removed.</p>
            <Button variant="destructive" onClick={reset}><Database /> Reset demo data…</Button>
          </CardContent>
        </Card>
      </Grid>
      {goalsOpen && <GoalsDialog onClose={() => setGoalsOpen(false)} />}
    </>
  );
}

function GoalsDialog({ onClose }: { onClose: () => void }) {
  const db = useData();
  const [f, setF] = React.useState(() => Object.fromEntries(GOAL_FIELDS.map((g) => [g.key, String(db.goals[g.key])])) as Record<GoalKey, string>);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (saveGoals(d, f), true)), setErrors, "Goals saved")) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Monthly goals</DialogTitle>
            <DialogDescription>Percentages must be between 0 and 100.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            {GOAL_FIELDS.map((g) => (
              <Field key={g.key} label={g.label} error={errors[g.key]}>
                <Input type="number" value={f[g.key]} onChange={(e) => setF({ ...f, [g.key]: e.target.value })} aria-invalid={!!errors[g.key]} />
              </Field>
            ))}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save goals</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
