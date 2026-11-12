"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { inr2, num } from "@/lib/utils";
import type { Staff } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { defaultProfile, profileGross, saveProfile, type ProfileInput } from "../lib/payroll";

export function SalaryProfileFormPage() {
  const { id } = useParams<{ id: string }>();
  const staff = useData().staff.find((s) => s.id === id);
  if (!staff)
    return (
      <>
        <PageHeader title="Salary profile" backHref="/salary-profiles" />
        <Card><EmptyState title="Staff member not found" description="It may have been deleted." action={<Button asChild variant="outline"><Link href="/salary-profiles">Back to salary profiles</Link></Button>} /></Card>
      </>
    );
  return <ProfileForm staff={staff} />;
}

function ProfileForm({ staff }: { staff: Staff }) {
  const db = useData();
  const router = useRouter();
  const p = defaultProfile(staff);
  const [f, setF] = React.useState<ProfileInput>({
    designation: p.designation, ctc: String(p.ctc), basic: String(p.basic), hra: String(p.hra), conv: String(p.conv), med: String(p.med), other: String(p.other),
    pfPct: String(p.pfPct), tds: String(p.tds), workDays: String(p.workDays), leavePaid: p.leavePaid, holidayPaid: p.holidayPaid,
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const gross = profileGross({ basic: num(f.basic), hra: num(f.hra), conv: num(f.conv), med: num(f.med), other: num(f.other) });
  const set = (k: keyof ProfileInput) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const numField = (k: keyof ProfileInput, label: string, hint?: string, step = "0.01") => (
    <Field label={label} hint={hint} error={errors[k]}>
      <Input type="number" min="0" step={step} value={String(f[k])} onChange={set(k)} aria-invalid={!!errors[k]} />
    </Field>
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (saveProfile(d, staff.id, f), true)), setErrors, "Salary profile saved")) router.push("/salary-profiles");
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={`Salary profile · ${staff.name}`} description={`${staff.designation} · ${db.branches.find((b) => b.id === staff.branchId)?.name ?? ""}`} backHref="/salary-profiles" />
      <div className="space-y-4 pb-6">
        <Card>
          <CardHeader title="Compensation" />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Designation"><Input value={f.designation} onChange={set("designation")} placeholder="e.g. Branch Manager" /></Field>
            {numField("ctc", "Monthly CTC (₹)", "Total cost to company per month")}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Salary components (earnings)" description="Gross cannot exceed the monthly CTC." />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {numField("basic", "Basic salary (₹)")}
            {numField("hra", "HRA (₹)")}
            {numField("conv", "Conveyance allowance (₹)")}
            {numField("med", "Medical allowance (₹)")}
            {numField("other", "Other allowances (₹)")}
            <Field label="Gross total (₹)"><Input value={inr2(gross)} disabled aria-label="Gross total" /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Deduction rules" />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {numField("pfPct", "PF % of basic (employee)", "Standard: 12%")}
            {numField("tds", "TDS per month (₹)", "Fixed monthly amount")}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Attendance settings" />
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">{numField("workDays", "Standard working days / month", undefined, "1")}</div>
            <div className="flex flex-wrap gap-x-8 gap-y-2">
              <CheckboxField label="Leave days counted as paid" checked={f.leavePaid} onCheckedChange={(v) => setF({ ...f, leavePaid: v === true })} />
              <CheckboxField label="Holiday days counted as paid" checked={f.holidayPaid} onCheckedChange={(v) => setF({ ...f, holidayPaid: v === true })} />
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <Button type="button" variant="outline" asChild><Link href="/salary-profiles">Cancel</Link></Button>
        <Button type="submit">Save profile</Button>
      </div>
    </form>
  );
}
