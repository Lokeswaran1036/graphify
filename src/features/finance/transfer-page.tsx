"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { inr2 } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { accountLabel, activeAccounts, postTransfer } from "./lib";

export function TransferPage() {
  const db = useData();
  const router = useRouter();
  const [f, setF] = React.useState({ from: "", to: "", amount: "", date: db.businessDate, narration: "" });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const options = activeAccounts(db).map((a) => ({ value: a.id, label: accountLabel(a) }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = submitForm(() => useDB.getState().update((d) => postTransfer(d, f)), setErrors);
    if (amt !== undefined) {
      toast.success(`Transferred ${inr2(amt)}`);
      router.push("/accounts");
    }
  };

  return (
    <>
      <PageHeader title="Ledger Transfer" description="Move money between two cash or bank accounts." backHref="/accounts" />
      <form onSubmit={submit} noValidate className="max-w-2xl">
        <Card>
          <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
            <Field label="From" required error={errors.from}>
              <Select value={f.from} onChange={set("from")} placeholder="— Select —" options={options} aria-invalid={!!errors.from} />
            </Field>
            <Field label="To" required error={errors.to}>
              <Select value={f.to} onChange={set("to")} placeholder="— Select —" options={options} aria-invalid={!!errors.to} />
            </Field>
            <Field label="Amount (₹)" required error={errors.amount}>
              <Input type="number" min="0.01" step="0.01" value={f.amount} onChange={set("amount")} aria-invalid={!!errors.amount} />
            </Field>
            <Field label="Date" error={errors.date}>
              <Input type="date" value={f.date} max={db.businessDate} onChange={set("date")} aria-invalid={!!errors.date} />
            </Field>
            <Field label="Narration" error={errors.narration} className="sm:col-span-2">
              <Input value={f.narration} onChange={set("narration")} aria-invalid={!!errors.narration} />
            </Field>
          </CardContent>
          <CardFooter>
            <Button asChild variant="outline"><Link href="/accounts">Cancel</Link></Button>
            <Button type="submit">Transfer</Button>
          </CardFooter>
        </Card>
      </form>
    </>
  );
}
