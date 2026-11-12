"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { CheckboxField, Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { saveCompany, type CompanyInput } from "./lib";

const FEATURES: { key: string; title: string; hint: string; child?: boolean }[] = [
  { key: "credit", title: "Credit Score Check", hint: "Master switch: shows the credit-score panel on the MFI loan form and the member-create pages" },
  { key: "equifax", title: "Equifax", hint: "Offer Equifax (PAN-based) as a credit-bureau option", child: true },
  { key: "crif", title: "CRIF", hint: "Offer CRIF (phone-based) as a credit-bureau option", child: true },
  { key: "aadhaar", title: "Aadhaar Verification (eKYC)", hint: "Offer Aadhaar-based eKYC panel on MFI loan form" },
  { key: "pan", title: "PAN Verification", hint: "Show PAN-card verification panel on MFI loan form" },
  { key: "bank", title: "Bank Account Verification", hint: "Validate account number + IFSC and fetch the account holder name" },
  { key: "mobile", title: "Mobile 360 Verification", hint: "Look up the subscriber name, operator and circle for a mobile number" },
  { key: "lpg", title: "LPG / Gas Connection", hint: "Verify a gas connection and fetch the consumer name" },
];

export function CompanyEditPage() {
  const db = useData();
  const router = useRouter();
  const c = db.company;
  const [f, setF] = React.useState<CompanyInput>({
    code: c.code, name: c.name, tagline: c.tagline ?? "", address: c.address, city: c.city, state: c.state, phone: c.phone, email: c.email,
    gstin: c.gstin, pan: c.pan, license: c.license, active: c.active, features: { ...c.features },
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const text = (k: keyof CompanyInput) => ({
    value: String(f[k]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }),
    "aria-invalid": !!errors[k],
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (saveCompany(d, f), true)), setErrors);
    if (ok) {
      toast.success("Company saved");
      router.push("/companies");
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={`Edit Company — ${c.name}`} description="Identity, contact, regulatory details and verification features." backHref="/companies" />
      <div className="space-y-4">
        <Card>
          <CardHeader title="Company identity" />
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Field label="Company code" required error={errors.code}><Input {...text("code")} /></Field>
            <Field label="Company name" required error={errors.name}><Input {...text("name")} /></Field>
            <Field label="Tagline" hint="Shown under the logo. Leave blank to hide." className="md:col-span-2">
              <Input {...text("tagline")} maxLength={40} placeholder="None" />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Contact details" />
          <CardContent className="grid gap-4 md:grid-cols-3">
            <Field label="Address" className="md:col-span-3"><Input {...text("address")} /></Field>
            <Field label="City"><Input {...text("city")} /></Field>
            <Field label="State"><Input {...text("state")} /></Field>
            <Field label="Phone" error={errors.phone}><Input {...text("phone")} /></Field>
            <Field label="Email" error={errors.email}><Input type="email" {...text("email")} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Regulatory" />
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="GSTIN" error={errors.gstin} hint="15 characters, e.g. 33ABCDE1234F1Z5"><Input {...text("gstin")} maxLength={15} /></Field>
              <Field label="PAN" error={errors.pan} hint="10 characters, e.g. ABCDE1234F"><Input {...text("pan")} maxLength={10} /></Field>
              <Field label="License no"><Input {...text("license")} /></Field>
            </div>
            <CheckboxField label="Active" checked={f.active} onCheckedChange={(v) => setF({ ...f, active: v === true })} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="MFI verification features" description="Enable the checks you want. Each enabled check appears as a panel on the New MFI Loan form." />
          <CardContent className="grid gap-3 md:grid-cols-2">
            {FEATURES.map((x) => (
              <div key={x.key} className={`rounded-xl border border-border p-3.5 ${x.child ? "md:ml-6" : ""}`}>
                <CheckboxField
                  label={x.title}
                  hint={x.hint}
                  checked={!!f.features[x.key] && (!x.child || !!f.features.credit)}
                  disabled={x.child && !f.features.credit}
                  onCheckedChange={(v) => setF({ ...f, features: { ...f.features, [x.key]: v === true } })}
                />
              </div>
            ))}
          </CardContent>
          <CardFooter>
            <Button asChild variant="outline"><Link href="/companies">Cancel</Link></Button>
            <Button type="submit"><Check /> Save changes</Button>
          </CardFooter>
        </Card>
      </div>
    </form>
  );
}
