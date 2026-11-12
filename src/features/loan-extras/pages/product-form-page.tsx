"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import type { ProductConfig } from "@/lib/domain/loan-requests";
import { cn, inr, inr2 } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { CheckboxField, Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { FeeField, FormBar, NotFound, NumField } from "../components/form-bits";
import { ScheduleEditor } from "../components/schedule-editor";
import { FEE_TYPES, emptyProductForm, generateRows, productQuote, productToForm, saveProduct, type ProductForm } from "../lib/products";

const FREQUENCIES = ["Weekly", "Fortnightly", "Monthly"].map((v) => ({ value: v, label: v }));
const METHODS = [{ value: "Flat", label: "Flat" }, { value: "Reducing", label: "Reducing" }];

export function ProductFormPage({ id }: { id?: string }) {
  const db = useData();
  const existing = id ? (db.products.find((p) => p.id === id) as ProductConfig | undefined) : undefined;
  if (id && !existing) return <NotFound what="Product" href="/products" label="Back to products" />;
  return <ProductEditor id={id} initial={existing ? productToForm(existing) : emptyProductForm()} />;
}

function ProductEditor({ id, initial }: { id?: string; initial: ProductForm }) {
  const db = useData();
  const router = useRouter();
  const [f, setF] = React.useState<ProductForm>(initial);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const quote = React.useMemo(() => productQuote(db, f), [db, f]);
  const set = <K extends keyof ProductForm>(k: K, v: ProductForm[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));
  };
  const hasEmi = quote.emi > 0;

  const generate = () => {
    const rows = submitForm(() => generateRows(db, f), setErrors);
    if (rows) setF((s) => ({ ...s, rows, tenure: String(rows.length) }));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = submitForm(() => useDB.getState().update((d) => saveProduct(d, id, f)), setErrors, id ? "Loan product updated." : "Loan product created.");
    if (saved) router.push(`/products/${saved}`);
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={id ? `Edit ${initial.name}` : "New loan product"} backHref={id ? `/products/${id}` : "/products"} description="Terms that pre-fill a new loan. The summary updates as you type." />
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_26rem]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Product details" />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Product name" required error={errors.name} className="sm:col-span-2">
                <Input aria-label="Product name" aria-invalid={!!errors.name} placeholder="e.g. Standard Group Loan 10K" value={f.name} onChange={(e) => set("name", e.target.value)} list="product-names" />
                <datalist id="product-names">{db.products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Textarea aria-label="Description" rows={2} placeholder="Optional" value={f.desc} onChange={(e) => set("desc", e.target.value)} />
              </Field>
              <NumField label="Loan amount (₹)" required value={f.amount} onChange={(v) => set("amount", v)} error={errors.amount} />
              <NumField label="Interest rate (% p.a.)" required value={f.rate} onChange={(v) => set("rate", v)} error={errors.rate} />
              <NumField label="Tenure (instalments)" required value={f.tenure} onChange={(v) => set("tenure", v)} error={errors.tenure} />
              <Field label="EMI frequency"><Select aria-label="EMI frequency" value={f.freq} onValueChange={(v) => set("freq", v as ProductForm["freq"])} options={FREQUENCIES} /></Field>
              <Field label="Interest calc type" className="sm:col-span-2" hint="Flat: interest on the original principal for the whole tenure. Reducing: interest on the outstanding balance.">
                <Select aria-label="Interest calc type" value={f.method} onValueChange={(v) => set("method", v as ProductForm["method"])} options={METHODS} />
              </Field>
              <CheckboxField className="sm:col-span-2" label="Advance interest deduction (Cut model)" hint="The whole interest is deducted up-front; the customer repays only principal." checked={f.cut} onCheckedChange={(v) => set("cut", v === true)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Fees and penalty" />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FeeField label="Processing fee" value={f.pfV} type={f.pfT} types={FEE_TYPES} onValue={(v) => set("pfV", v)} onType={(v) => set("pfT", v)} error={errors.pfV} />
              <FeeField label="Insurance premium" value={f.piV} type={f.piT} types={FEE_TYPES} onValue={(v) => set("piV", v)} onType={(v) => set("piT", v)} error={errors.piV} />
              <FeeField label="Document charge" value={f.pdV} type={f.pdT} types={FEE_TYPES} onValue={(v) => set("pdV", v)} onType={(v) => set("pdT", v)} error={errors.pdV} />
              <NumField label="GST on fees (%)" value={f.gst} onChange={(v) => set("gst", v)} error={errors.gst} />
              <Field label="Penalty rate (per day)" error={errors.pen} hint="Penalty on the overdue amount per overdue day">
                <div className="flex gap-2">
                  <Input type="number" inputMode="decimal" step="any" min={0} aria-label="Penalty rate" aria-invalid={!!errors.pen} value={f.pen} onChange={(e) => set("pen", e.target.value)} className="tabular min-w-0 flex-1" />
                  <Select aria-label="Penalty unit" value={f.penU} onValueChange={(v) => set("penU", v)} options={[{ value: "%", label: "%" }, { value: "₹", label: "₹" }]} className="w-20" />
                </div>
              </Field>
              <NumField label="Grace days" value={f.grace} onChange={(v) => set("grace", v)} error={errors.grace} />
              <NumField label="Pre-closure fine (%)" value={f.pre} onChange={(v) => set("pre", v)} error={errors.pre} />
              <NumField label="Minimum lock-in (days)" value={f.lock} onChange={(v) => set("lock", v)} error={errors.lock} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 xl:sticky xl:top-20">
          <Card>
            <CardHeader title="Computed summary" />
            <CardContent className="divide-y divide-border/60">
              <KV label="EMI amount">{hasEmi ? inr2(quote.emi) : "—"}</KV>
              <KV label="Total interest">{hasEmi ? inr2(quote.totalInt) : "—"}</KV>
              <KV label="Net disbursed"><span className={cn(hasEmi && "text-success")}>{hasEmi ? inr2(quote.net) : "—"}</span></KV>
            </CardContent>
          </Card>
          <Card>
            <CardHeader title="EMI schedule" description={f.rows.length ? `Custom schedule · ${f.rows.length} rows · EMI ${inr(quote.emi)}` : "Optional. Without rows the schedule is computed from the terms."} />
            <CardContent>
              <ScheduleEditor rows={f.rows} onChange={(rows) => set("rows", rows)} onGenerate={generate} error={errors.sched} />
            </CardContent>
          </Card>
        </div>
      </div>

      <FormBar>
        <span className="tabular text-[13px] text-muted-foreground">EMI <b className="text-foreground">{hasEmi ? inr(quote.emi) : "—"}</b></span>
        <span className="flex-1" />
        <Button asChild variant="outline"><Link href={id ? `/products/${id}` : "/products"}>Cancel</Link></Button>
        <Button type="submit"><Save /> Save product</Button>
      </FormBar>
    </form>
  );
}
