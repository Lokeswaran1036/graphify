"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { Alert } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { incentiveInput, saveIncentiveConfig, type IncentiveInput, type SlabInput } from "../lib/incentive";

export function IncentiveRulesPage() {
  const db = useData();
  const [f, setF] = React.useState<IncentiveInput>(() => incentiveInput(db.incentive));
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = (k: Exclude<keyof IncentiveInput, "slabs">) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const setSlab = (i: number, k: keyof SlabInput) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, slabs: f.slabs.map((s, n) => (n === i ? { ...s, [k]: e.target.value } : s)) });
  const addSlab = () => setF({ ...f, slabs: [...f.slabs, { min: f.slabs.at(-1)?.max || "0", max: "", disb: "0", coll: "0", int: "0" }] });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    submitForm(() => useDB.getState().update((d) => (saveIncentiveConfig(d, f), true)), setErrors, "Incentive configuration saved");
  };
  const rate = (k: "disb" | "coll" | "int" | "penalty", label: string, hint: string, step: string) => (
    <Field label={label} required hint={hint} error={errors[k]}>
      <Input type="number" min="0" step={step} value={f[k]} onChange={set(k)} aria-invalid={!!errors[k]} />
    </Field>
  );

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="Incentive rules" description="How monthly incentives are worked out for MFI staff." backHref="/incentives" />
      <Alert tone="info" className="mb-4">
        Saving here only affects MFI staff payouts. Disbursement, collection and interest values are percentages (0.5 means 0.5%). The penalty is a flat rupee amount deducted per overdue loan.
      </Alert>
      <div className="space-y-4 pb-6">
        <Card>
          <CardHeader title="Eligibility" />
          <CardContent className="grid gap-4 md:grid-cols-3">
            <Field label="Branch" hint="Leave blank for company-wide">
              <Select value={f.branchId} onChange={set("branchId")} placeholder="Company wide (all branches)" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} />
            </Field>
            <Field label="Effective from" required error={errors.effective}>
              <Input type="date" value={f.effective} onChange={set("effective")} aria-invalid={!!errors.effective} />
            </Field>
            <Field label="Min disbursement to qualify (₹)" error={errors.minDisb}>
              <Input type="number" min="0" value={f.minDisb} onChange={set("minDisb")} aria-invalid={!!errors.minDisb} />
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Incentive rates" description="Flat rates, used only when there are no slab tiers." />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {rate("disb", "Disbursement incentive (%)", "% of total loans disbursed", "0.01")}
            {rate("coll", "Collection incentive (%)", "% of principal collected", "0.01")}
            {rate("int", "Interest incentive (%)", "% of interest collected", "0.01")}
            {rate("penalty", "Penalty per overdue loan (₹)", "Deducted per overdue loan handled", "1")}
          </CardContent>
        </Card>
        <Card>
          <CardHeader
            title="Slab tiers"
            description="Cumulative monthly, like income-tax brackets: each slab applies its % to the part of the total inside Min to Max. Leave Max blank on the top tier. When slabs exist they override the flat rates; remove all rows to use flat rates."
            actions={<Button type="button" size="sm" variant="outline" onClick={addSlab}><Plus /> Add slab tier</Button>}
          />
          <CardContent>
            {f.slabs.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No slabs: the flat rates above apply.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="w-8 pb-2 font-medium">#</th>
                      <th className="pb-2 pr-2 font-medium">Min (₹)</th>
                      <th className="pb-2 pr-2 font-medium">Max (₹), blank = no limit</th>
                      <th className="pb-2 pr-2 font-medium">Disb (%)</th>
                      <th className="pb-2 pr-2 font-medium">Coll (%)</th>
                      <th className="pb-2 pr-2 font-medium">Int (%)</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {f.slabs.map((s, i) => (
                      <tr key={i}>
                        <td className="py-1 text-muted-foreground">{i + 1}</td>
                        {(["min", "max", "disb", "coll", "int"] as const).map((k) => (
                          <td key={k} className="py-1 pr-2">
                            <Input type="number" min="0" step={k === "min" || k === "max" ? "1" : "0.01"} value={s[k]} onChange={setSlab(i, k)} aria-label={`Slab ${i + 1} ${k}`} />
                          </td>
                        ))}
                        <td className="py-1"><Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove slab ${i + 1}`} onClick={() => setF({ ...f, slabs: f.slabs.filter((_, n) => n !== i) })}><X /></Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <Button type="submit">Save configuration</Button>
      </div>
    </form>
  );
}
