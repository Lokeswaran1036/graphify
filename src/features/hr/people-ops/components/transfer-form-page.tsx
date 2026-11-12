"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { branchName } from "@/lib/engine";
import { useData } from "@/lib/store";
import { addDays, pd } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { commit } from "../lib/commit";
import { requestTransfer, transfersOf } from "../lib/transfers";
import type { Transfer } from "../lib/types";

export function TransferFormPage() {
  const db = useData();
  const router = useRouter();
  const [staffId, setStaffId] = React.useState("");
  const [to, setTo] = React.useState("");
  const [date, setDate] = React.useState(db.businessDate);
  const [type, setType] = React.useState<Transfer["type"]>("Permanent");
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const staff = db.staff.find((s) => s.id === staffId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!staff) err.staff = "Select a staff member";
    if (!db.branches.some((b) => b.id === to)) err.to = "Select the destination branch";
    if (!date || isNaN(+pd(date)) || date < "2000-01-01" || date > addDays(db.businessDate, 366)) err.date = "Enter a valid effective date";
    if (staff && to && staff.branchId === to) err.to = "Staff is already in that branch";
    if (staff && transfersOf(db).some((x) => x.staffId === staff.id && x.status === "Pending")) err.staff = "This staff already has a pending transfer request";
    setErrors(err);
    if (Object.keys(err).length) return;
    if (commit((d) => requestTransfer(d, { staffId, to, date, type, reason }), "Transfer request submitted")) router.push("/staff-transfer");
  };

  return (
    <>
      <PageHeader title="Request staff transfer" description="Ask to move a staff member to another branch." backHref="/staff-transfer" />
      <form onSubmit={submit} noValidate className="max-w-2xl">
        <Card>
          <CardContent className="space-y-4">
            <Field label="Staff member" required error={errors.staff}>
              <Select value={staffId} onValueChange={setStaffId} placeholder="Select staff" aria-invalid={!!errors.staff} aria-label="Staff member" options={db.staff.filter((s) => s.active).map((s) => ({ value: s.id, label: `${s.name} (${branchName(db, s.branchId)})` }))} />
            </Field>
            <Field label="Transfer to branch" required error={errors.to}>
              <Select value={to} onValueChange={setTo} placeholder="Select branch" aria-invalid={!!errors.to} aria-label="Transfer to branch" options={db.branches.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Effective date" required error={errors.date}>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} aria-label="Effective date" />
              </Field>
              <Field label="Transfer type">
                <Select value={type} onValueChange={(v) => setType(v as Transfer["type"])} aria-label="Transfer type" options={[{ value: "Permanent", label: "Permanent" }, { value: "Temporary", label: "Temporary" }]} />
              </Field>
            </div>
            <Field label="Reason">
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Reason for transfer..." aria-label="Reason" />
            </Field>
            <div className="flex gap-2 pt-1">
              <Button type="submit">Submit request</Button>
              <Button asChild variant="outline"><Link href="/staff-transfer">Cancel</Link></Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </>
  );
}
