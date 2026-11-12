"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { schemeConfig } from "@/lib/domain/loan-requests";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { FeeField, FormBar, NotFound, NumField } from "../components/form-bits";
import { ELIGIBLE_GROUPS, SCHEME_FEE_TYPES, emptySchemeForm, saveScheme, schemeToForm, type SchemeForm } from "../lib/schemes";

const GROUPS = ELIGIBLE_GROUPS.map((v) => ({ value: v, label: v }));
const CALC = [{ value: "Reducing", label: "Reducing / Diminishing Balance" }, { value: "Flat", label: "Flat Rate" }];
const FREQ = [{ value: "Weekly", label: "Weekly EMI" }, { value: "Fortnightly", label: "Fortnightly EMI" }, { value: "Monthly", label: "Monthly EMI" }];

export function SchemeFormPage({ id }: { id?: string }) {
  const db = useData();
  const existing = id ? db.schemes.find((s) => s.id === id) : undefined;
  if (id && !existing) return <NotFound what="Scheme" href="/schemes" label="Back to schemes" />;
  return <SchemeEditor id={id} initial={existing ? schemeToForm(schemeConfig(db, existing)) : emptySchemeForm(db)} />;
}

function SchemeEditor({ id, initial }: { id?: string; initial: SchemeForm }) {
  const router = useRouter();
  const [f, setF] = React.useState<SchemeForm>(initial);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = <K extends keyof SchemeForm>(k: K, v: SchemeForm[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));
  };
  const num = (k: keyof SchemeForm, label: string, extra: { hint?: string; required?: boolean } = {}) => (
    <NumField label={label} value={f[k] as string} onChange={(v) => set(k, v)} error={errors[k]} {...extra} />
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = submitForm(() => useDB.getState().update((d) => saveScheme(d, id, f)), setErrors, id ? "Scheme updated" : "Scheme created");
    if (saved) router.push("/schemes");
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={id ? `Edit ${initial.name}` : "New MFI scheme"} backHref="/schemes" description="Limits and fees here are enforced whenever a loan is created under this scheme." />
      <div className="space-y-4">
        <Card>
          <CardHeader title="Basic details" />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Scheme name" required error={errors.name}>
              <Input aria-label="Scheme name" aria-invalid={!!errors.name} placeholder="e.g. JLG Standard Loan" value={f.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Description"><Input aria-label="Description" placeholder="Short description" value={f.desc} onChange={(e) => set("desc", e.target.value)} /></Field>
            <Field label="Loan category"><Input aria-label="Loan category" value={f.cat} onChange={(e) => set("cat", e.target.value)} /></Field>
            <Field label="Eligible groups"><Select aria-label="Eligible groups" value={f.groups} onValueChange={(v) => set("groups", v)} options={GROUPS} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Interest configuration" />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {num("rate", "Interest rate (% per annum)", { required: true, hint: "Annual flat or reducing rate" })}
            <Field label="Calculation type"><Select aria-label="Calculation type" value={f.calc} onValueChange={(v) => set("calc", v as SchemeForm["calc"])} options={CALC} /></Field>
            <Field label="EMI / collection frequency"><Select aria-label="EMI frequency" value={f.freq} onValueChange={(v) => set("freq", v as SchemeForm["freq"])} options={FREQ} /></Field>
            {num("mor", "Moratorium (months)", { hint: "No EMI during the moratorium period" })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Loan limits and tenure" />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {num("minTen", "Min tenure (months)", { required: true })}
            {num("maxTen", "Max tenure (months)", { required: true })}
            {num("minAmt", "Min loan amount (₹)", { required: true })}
            <NumField label="Max loan amount (₹)" value={f.maxAmt} onChange={(v) => set("maxAmt", v)} error={errors.maxAmt} placeholder="Leave blank for no limit" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Fees and penalty" />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <FeeField label="Processing fee" value={f.pf} type={f.pfT} types={SCHEME_FEE_TYPES} onValue={(v) => set("pf", v)} onType={(v) => set("pfT", v)} error={errors.pf} hint="Deducted at disbursement" />
            <FeeField label="Insurance premium" value={f.ins} type={f.insT} types={SCHEME_FEE_TYPES} onValue={(v) => set("ins", v)} onType={(v) => set("insT", v)} error={errors.ins} hint="Deducted at disbursement" />
            <FeeField label="Document charge" value={f.doc} type={f.docT} types={SCHEME_FEE_TYPES} onValue={(v) => set("doc", v)} onType={(v) => set("docT", v)} error={errors.doc} hint="Deducted at disbursement" />
            {num("gst", "GST on fees (%)", { hint: "Applied on the processing fee (typically 18%)" })}
            <Field label="Penalty rate (per day)" error={errors.pen} hint="Percent of overdue outstanding principal per overdue day">
              <div className="flex gap-2">
                <Input type="number" inputMode="decimal" step="any" min={0} aria-label="Penalty rate" aria-invalid={!!errors.pen} value={f.pen} onChange={(e) => set("pen", e.target.value)} className="tabular min-w-0 flex-1" />
                <Select aria-label="Penalty unit" value={f.penU} onValueChange={(v) => set("penU", v)} options={[{ value: "%", label: "%" }, { value: "₹", label: "₹" }]} className="w-20" />
              </div>
            </Field>
            {num("grace", "Grace days", { hint: "Penalty waived within the grace period" })}
            {num("maxConc", "Max concurrent loans", { hint: "Active loans per member under this scheme" })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Pre-closure settings" />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {num("pre", "Pre-closure charge (%)", { hint: "% of outstanding principal charged when the borrower pre-closes (0 = no charge)" })}
            {num("lock", "Minimum lock-in (days)", { hint: "Charge is waived once the loan is older than this (0 = always charged)" })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Special features" />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <CheckboxField label="Advance interest deduction (Cut model)" hint="The whole interest is deducted up-front; the customer repays only principal" checked={f.adv} onCheckedChange={(v) => set("adv", v === true)} />
            <CheckboxField label="Interest rebate on pre-closure (Rule of 78)" hint="Rebate on the remaining interest for early closure" checked={f.r78} onCheckedChange={(v) => set("r78", v === true)} />
            <CheckboxField label="Requires manager approval" hint="New loans go to Pending Approval before becoming Active" checked={f.mgr} onCheckedChange={(v) => set("mgr", v === true)} />
            <CheckboxField label="PMMY eligible" hint="Pradhan Mantri Mudra Yojana" checked={f.pmmy} onCheckedChange={(v) => set("pmmy", v === true)} />
            <CheckboxField label="Active" hint="Available for new loan applications" checked={f.active} onCheckedChange={(v) => set("active", v === true)} />
          </CardContent>
        </Card>
      </div>

      <FormBar>
        <span className="flex-1" />
        <Button asChild variant="outline"><Link href="/schemes">Cancel</Link></Button>
        <Button type="submit"><Check /> {id ? "Save scheme" : "Create scheme"}</Button>
      </FormBar>
    </form>
  );
}
