"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { CheckboxField, Field, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { cn } from "@/lib/utils";
import { savePolicy, type PolicyInput } from "./lib";
import { DEFAULT_BACKDATE_DAYS } from "@/lib/domain/policy-rules";
import { Input } from "@/components/ui/form";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";

type Draft = PolicyInput;

const SUNDAY = [
  { value: "Off", label: "Off — keep Sunday dates (default)" },
  { value: "Next", label: "Move to Monday (next day)" },
  { value: "Prev", label: "Move to Saturday (previous day)" },
];

export function PolicyPage() {
  const db = useData();
  const P = db.policy;
  const [f, setF] = React.useState<Draft>({
    cgt: !!P.cgt, loanVoid: !!P.loanVoid, sundayRule: P.sundayRule, insurance: P.insurance, gstFees: P.gstFees,
    backDateDays: P.backDateDays ?? DEFAULT_BACKDATE_DAYS, requireApproval: !!P.requireApproval, voidNeedsApproval: !!P.voidNeedsApproval,
    gpsOnCollect: !!P.gpsOnCollect, goldRecalcInterest: P.goldRecalcInterest !== false, autoBusinessDate: P.autoBusinessDate !== false, branchScope: P.branchScope !== false,
    attWindow: P.attWindow ?? { on: false, inFrom: "", inTo: "", outFrom: "", outTo: "" },
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const win = (k: keyof Draft["attWindow"]) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, attWindow: { ...p.attWindow, [k]: e.target.value } }));

  const save = () => {
    submitForm(() => useDB.getState().update((d) => savePolicy(d, f)), setErrors, "Accounting policy saved");
  };

  return (
    <>
      <PageHeader title="Accounting Policy" description="Rules that affect loan creation, EMI dates and how fees are classified in Forecast & Budget." backHref="/settings" />
      <Card>
        <CardHeader title="Business date" />
        <CardContent>
          <CheckboxField label="Follow today's date automatically (recommended)" hint="When ON, the business date is today's date and rolls over by itself at midnight, so dues, overdue days and dashboards are always current. Turn OFF to control it yourself with the end-of-day roll in System Settings." checked={f.autoBusinessDate} onCheckedChange={(v) => setF((p) => ({ ...p, autoBusinessDate: v === true }))} />
        </CardContent>

        <CardHeader title="Branch limit" />
        <CardContent>
          <CheckboxField label="Limit each user to their own branch (recommended)" hint="When ON, everyone except an Admin sees only the members, loans, groups, accounts and cash-book entries of their own branch. Admins always see every branch. Turn OFF if staff work across branches." checked={f.branchScope} onCheckedChange={(v) => setF((p) => ({ ...p, branchScope: v === true }))} />
        </CardContent>

        <CardHeader title="CGT / GRT (group lending)" />
        <CardContent>
          <CheckboxField label="Require the CGT / GRT process before group loans" hint={'When ON, a JLG / group loan can only be created once the group is marked "CGT/GRT completed" (edit the group). Uncheck to make the process optional.'} checked={f.cgt} onCheckedChange={(v) => setF((p) => ({ ...p, cgt: v === true }))} />
        </CardContent>

        <CardHeader title="Loan void" />
        <CardContent>
          <CheckboxField label="Allow loan disbursement void" hint="When ON, admins can void a loan disbursement that has no payments (the net amount returns to the account). Uncheck to disable the void action for the company." checked={f.loanVoid} onCheckedChange={(v) => setF((p) => ({ ...p, loanVoid: v === true }))} />
          <div className="mt-3">
            <CheckboxField label="Require approval before a void takes effect" hint="When ON, a void becomes a maker-checker request: another Admin or Branch Manager approves it under Pending Approvals before the cash returns. Applies only while Allow loan disbursement void is ON." checked={f.voidNeedsApproval && f.loanVoid} disabled={!f.loanVoid} onCheckedChange={(v) => setF((p) => ({ ...p, voidNeedsApproval: v === true }))} />
          </div>
        </CardContent>

        <CardHeader title="Loan approval" />
        <CardContent>
          <CheckboxField label="Require approval before disbursement (MFI loans)" hint="When ON, every MFI loan is created as a pending request and must be approved under Pending Approvals before cash is disbursed. The approval switch on the loan form is locked ON." checked={f.requireApproval} onCheckedChange={(v) => setF((p) => ({ ...p, requireApproval: v === true }))} />
        </CardContent>

        <CardHeader title="Back-date window" description="How many days in the past a loan date, disbursement date, collection or payment date may be set." />
        <CardContent>
          <Field label="Days back allowed" error={errors.backDateDays} hint="0 = today only, 31 = about a month, 60 = about two months. Default 30." className="max-w-xs">
            <Input type="number" min={0} max={365} step={1} value={Number.isNaN(f.backDateDays) ? "" : f.backDateDays} onChange={(e) => setF((p) => ({ ...p, backDateDays: e.target.value === "" ? Number.NaN : Number(e.target.value) }))} aria-invalid={!!errors.backDateDays} />
          </Field>
        </CardContent>

        <CardHeader title="EMI schedule dates" description="What to do when a generated EMI / instalment due date lands on a Sunday. Applies to newly created loans only; amounts never change." />
        <CardContent>
          <Field label="Sunday rule" className="max-w-sm">
            <Select value={f.sundayRule} onValueChange={(v) => setF((p) => ({ ...p, sundayRule: v as Draft["sundayRule"] }))} options={SUNDAY} aria-label="Sunday EMI date rule" />
          </Field>
        </CardContent>

        <CardHeader title="Insurance premium" description={<>Controls how collected insurance premium is classified. Currently <b>{P.insurance}</b>. Affects income in Forecast &amp; Budget.</>} />
        <CardContent className="grid gap-3 md:grid-cols-2">
          <Choice name="insurance" value="Liability" current={f.insurance} onSelect={(v) => setF((p) => ({ ...p, insurance: v }))} title="Liability — pass-through" hint="Held as insurance premium payable until you remit it to the insurer. Does not hit P&L." isDefault />
          <Choice name="insurance" value="Income" current={f.insurance} onSelect={(v) => setF((p) => ({ ...p, insurance: v }))} title="Income — kept as revenue" hint="Premium is recognised as income at disbursement. Use only if your model retains the full premium." />
        </CardContent>

        <CardHeader title="GST on fees" />
        <CardContent className="grid gap-3 md:grid-cols-2">
          <Choice name="gstFees" value="Liability" current={f.gstFees} onSelect={(v) => setF((p) => ({ ...p, gstFees: v }))} title="Liability — remit to government" hint="Standard GST treatment: held as GST payable until filed." isDefault />
          <Choice name="gstFees" value="Income" current={f.gstFees} onSelect={(v) => setF((p) => ({ ...p, gstFees: v }))} title="Income — kept as revenue" hint="Non-standard. Only if your accountant has explicitly recommended this." />
        </CardContent>

        <CardHeader title="Field collection (GPS)" />
        <CardContent>
          <CheckboxField label="Require GPS location when collecting in the field" hint="When ON, saving a collection asks for the device location and stores it on every receipt. Saving is blocked if location is denied or unavailable. Leave OFF for back-office or branch-counter collection." checked={f.gpsOnCollect} onCheckedChange={(v) => setF((p) => ({ ...p, gpsOnCollect: v === true }))} />
        </CardContent>

        <CardHeader title="Attendance time window" />
        <CardContent className="space-y-3">
          <CheckboxField label="Restrict attendance marking to a time window" hint="When ON, staff can only record check-in and check-out times inside these windows. Admins can still correct attendance outside them." checked={f.attWindow.on} onCheckedChange={(v) => setF((p) => ({ ...p, attWindow: { ...p.attWindow, on: v === true } }))} />
          {f.attWindow.on && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Check-in from"><Input type="time" value={f.attWindow.inFrom} onChange={win("inFrom")} /></Field>
                <Field label="Check-in until"><Input type="time" value={f.attWindow.inTo} onChange={win("inTo")} /></Field>
                <Field label="Check-out from"><Input type="time" value={f.attWindow.outFrom} onChange={win("outFrom")} /></Field>
                <Field label="Check-out until"><Input type="time" value={f.attWindow.outTo} onChange={win("outTo")} /></Field>
              </div>
              {errors.attWindow && <p className="text-xs text-danger">{errors.attWindow}</p>}
            </>
          )}
        </CardContent>

        <CardHeader title="Gold loans: payment collection" />
        <CardContent>
          <CheckboxField label="Recalculate interest to the payment date when collecting" hint="When ON (default), changing the payment date on the gold collect form recalculates interest and penalty up to that date, so back-dated payments on old loans are not overcharged. Turn OFF to always charge interest up to today's date." checked={f.goldRecalcInterest} onCheckedChange={(v) => setF((p) => ({ ...p, goldRecalcInterest: v === true }))} />
        </CardContent>

        <CardFooter className="justify-between">
          <span className="text-xs text-muted-foreground">Changes apply immediately to current and past-dated data on Forecast &amp; Budget.</span>
          <Button onClick={save}><Check /> Save policy</Button>
        </CardFooter>
      </Card>
    </>
  );
}

function Choice({ name, value, current, onSelect, title, hint, isDefault }: { name: string; value: "Liability" | "Income"; current: string; onSelect: (v: "Liability" | "Income") => void; title: string; hint: string; isDefault?: boolean }) {
  const on = current === value;
  return (
    <label className={cn("flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors", on ? "border-primary bg-primary-soft" : "border-border hover:bg-muted/50")}>
      <input type="radio" name={name} value={value} checked={on} onChange={() => onSelect(value)} className="mt-1 size-4 accent-[var(--primary)]" />
      <span className="text-sm">
        <span className="flex items-center gap-2 font-semibold">{title} {isDefault && <Badge tone="warning">DEFAULT</Badge>}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}
