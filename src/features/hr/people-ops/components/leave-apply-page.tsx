"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useData } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { CheckboxField, Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { commit } from "../lib/commit";
import { applyLeave, leaveDays, leaveTypesOf, myStaffId } from "../lib/leave";

export function LeaveApplyPage() {
  const db = useData();
  const router = useRouter();
  const [typeId, setTypeId] = React.useState("");
  const [from, setFrom] = React.useState(db.businessDate);
  const [to, setTo] = React.useState(db.businessDate);
  const [half, setHalf] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const preview = from && to && to >= from && !isNaN(+new Date(from)) && !isNaN(+new Date(to)) ? leaveDays(db, from, to, half) : NaN;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!typeId) err.type = "Select a leave type";
    if (!from) err.from = "Enter the From date";
    if (!to) err.to = "Enter the To date";
    if (from && to && to < from) err.to = "To date cannot be before From date";
    if (!reason.trim()) err.reason = "Enter the reason for leave";
    setErrors(err);
    if (Object.keys(err).length) return;
    if (commit((d) => applyLeave(d, { typeId, from, to, half, reason: reason.trim() }), "Leave application submitted.")) router.push("/leave");
  };

  return (
    <>
      <PageHeader title="Apply for leave" description="Weekly-off days inside the range are not counted." backHref="/leave" />
      {!myStaffId(db) && (
        <div className="mb-4 max-w-3xl">
          <Alert tone="warning" title="Your user is not linked to a staff record">Add yourself under Staff first; leave cannot be submitted until then.</Alert>
        </div>
      )}
      <form onSubmit={submit} noValidate className="max-w-3xl">
        <Card>
          <CardContent className="space-y-4">
            <Field label="Leave type" required error={errors.type}>
              <Select value={typeId} onValueChange={setTypeId} placeholder="Select" aria-invalid={!!errors.type} aria-label="Leave type" options={leaveTypesOf(db).filter((t) => t.active).map((t) => ({ value: t.id, label: `${t.name} (${t.max} days/yr)` }))} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From date" required error={errors.from}>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-invalid={!!errors.from} aria-label="From date" />
              </Field>
              <Field label="To date" required error={errors.to}>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={!!errors.to} aria-label="To date" />
              </Field>
            </div>
            <CheckboxField label="Half day" hint="Only for a single date." checked={half} onCheckedChange={(v) => setHalf(v === true)} />
            <Field label="Reason" required error={errors.reason} hint={!isNaN(preview) ? `${preview} day${preview === 1 ? "" : "s"} will be counted.` : undefined}>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Brief reason for leave..." aria-invalid={!!errors.reason} aria-label="Reason" />
            </Field>
            <div className="flex gap-2 pt-1">
              <Button type="submit">Submit application</Button>
              <Button asChild variant="outline"><Link href="/leave">Cancel</Link></Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </>
  );
}
