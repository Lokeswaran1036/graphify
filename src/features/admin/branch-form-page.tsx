"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import type { Branch } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { saveBranch, type BranchInput } from "./lib";

/** New branch (no `branchId`) or edit an existing one. */
export function BranchFormPage({ branchId }: { branchId?: string }) {
  const db = useData();
  const branch = branchId ? db.branches.find((b) => b.id === branchId) : undefined;
  if (branchId && !branch) {
    return (
      <>
        <PageHeader title="Branch not found" backHref="/branches" />
        <EmptyState title="Branch not found" description="This branch does not exist or was removed." action={<Button asChild><Link href="/branches">Back to branches</Link></Button>} />
      </>
    );
  }
  return <BranchForm branch={branch} />;
}

function BranchForm({ branch }: { branch?: Branch }) {
  const db = useData();
  const router = useRouter();
  const [f, setF] = React.useState<BranchInput>({
    type: branch?.type ?? "Branch", code: branch?.code ?? "", name: branch?.name ?? "", manager: branch?.manager ?? "", phone: branch?.phone ?? "",
    email: branch?.email ?? "", city: branch?.city ?? "", address: branch?.address ?? "", active: branch?.active ?? true,
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const text = (k: keyof BranchInput) => ({
    value: String(f[k]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }),
    "aria-invalid": !!errors[k],
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (saveBranch(d, f, branch?.id), true)), setErrors);
    if (ok) {
      toast.success("Branch saved");
      router.push("/branches");
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        title={branch ? `Edit Branch — ${branch.name}` : "New Branch"}
        description={branch ? undefined : "A cash drawer account is created automatically for the new branch."}
        backHref="/branches"
      />
      <Card>
        <CardHeader title="Branch details" />
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Company"><Input value={db.company.name} disabled readOnly /></Field>
            <Field label="Branch type">
              <Select value={f.type} onValueChange={(type) => setF({ ...f, type })} options={["HO", "Branch"].map((v) => ({ value: v, label: v }))} />
            </Field>
            <Field label="Branch code" required error={errors.code}><Input {...text("code")} /></Field>
            <Field label="Branch name" required error={errors.name}><Input {...text("name")} /></Field>
            <Field label="Manager name"><Input {...text("manager")} /></Field>
            <Field label="Phone" error={errors.phone} hint="10 to 12 digits"><Input inputMode="numeric" {...text("phone")} /></Field>
            <Field label="Email" error={errors.email}><Input type="email" {...text("email")} /></Field>
            <Field label="City"><Input {...text("city")} /></Field>
            <Field label="Address" className="md:col-span-3"><Input {...text("address")} /></Field>
          </div>
          <Field error={errors.active}>
            <CheckboxField label="Active branch" checked={f.active} onCheckedChange={(v) => setF({ ...f, active: v === true })} />
          </Field>
        </CardContent>
        <CardFooter>
          <Button asChild variant="outline"><Link href="/branches">Cancel</Link></Button>
          <Button type="submit"><Check /> Save changes</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
