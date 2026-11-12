"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { calcFull, type ProductConfig } from "@/lib/domain/loan-requests";
import { inr, inr2, num } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { SchedulePreview } from "@/features/loans/components/schedule-preview";
import { staffOptions } from "@/features/loans/lib/options";
import { FormBar, NumField } from "../components/form-bits";
import { activeMembers, batchPricing, createGroupBatch, meetingFirst, type BatchForm } from "../lib/batch";

const FREQUENCIES = ["Weekly", "Fortnightly", "Monthly"].map((v) => ({ value: v, label: v }));
const METHODS = [{ value: "Reducing", label: "Reducing / Diminishing Balance" }, { value: "Flat", label: "Flat" }];
const MODELS = [{ value: "Standard", label: "Standard: interest collected with each EMI" }, { value: "Cut", label: "Cut model" }, { value: "Front", label: "Front-loaded" }];

export function GroupBatchPage() {
  const db = useData();
  const router = useRouter();
  const queryGroup = useSearchParams().get("g") ?? "";
  const [f, setF] = React.useState<BatchForm>(() => ({
    groupId: db.groups.some((g) => g.id === queryGroup && g.status === "Active") ? queryGroup : "", agentId: "", productId: "", amount: "0", rate: "0", method: "Reducing", model: "Standard",
    freq: "Weekly", tenure: "0", mor: "0", pf: "0", ins: "0", gst: "0", doc: "0", sav: "0", loanDate: db.businessDate, disbDate: db.businessDate, firstEmi: "", remarks: "",
  }));
  /** The first EMI date follows the group's meeting day until the user types one in. */
  const [firstEmiTouched, setFirstEmiTouched] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const group = db.groups.find((g) => g.id === f.groupId);
  const autoFirst = f.disbDate ? meetingFirst(group, f.disbDate, f.freq) : "";
  const firstEmi = firstEmiTouched ? f.firstEmi : autoFirst;
  // eslint-disable-next-line react-hooks/preserve-manual-memoization -- the draft rows are derived from the group on purpose
  const quote = React.useMemo(() => calcFull(db, batchPricing({ ...f, firstEmi })), [db, f, firstEmi]);
  const members = group ? activeMembers(db, group).length : 0;
  const hasEmi = quote.emi > 0;

  const set = <K extends keyof BatchForm>(k: K, v: BatchForm[K], resetFirst = false) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));
    if (resetFirst) setFirstEmiTouched(false);
  };
  const num_ = (k: keyof BatchForm, label: string, extra: { hint?: string; required?: boolean } = {}) => (
    <NumField label={label} value={f[k]} onChange={(v) => set(k, v)} error={errors[k]} {...extra} />
  );
  const applyProduct = (id: string) => {
    const p = db.products.find((x) => x.id === id) as ProductConfig | undefined;
    if (!p) return set("productId", "");
    setF((s) => ({
      ...s, productId: id, amount: String(p.amount), rate: String(p.rate), method: p.method, model: p.model, freq: p.freq, tenure: String(p.tenure),
      pf: String(p.pf), ins: String(p.ins), gst: String(p.gst), doc: String(p.docPct || 0),
    }));
    setFirstEmiTouched(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitForm(() => useDB.getState().update((d) => createGroupBatch(d, { ...f, firstEmi })), setErrors);
    if (!res) return;
    toast.success(`Group batch ${res.batch.no} created with ${res.count} loan request(s), sent for review and approval.`);
    router.push(`/loans/group-batches/${res.batch.id}`);
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        title="Group batch loan" backHref="/loans/group-batches"
        description="One uniform loan request per active member of a group. Nothing is disbursed here: every request is created as Pending Approval."
        actions={<Button asChild variant="outline"><Link href="/loans/group-batches">All batches</Link></Button>}
      />
      <Alert tone="info" className="mb-4">
        Every active member of the chosen group gets an identical request (same amount, rate, tenure and dates). After approval, disburse them together from Bulk disbursement. If CGT is enforced, the group must have it completed.
      </Alert>

      <div className="space-y-4">
        <Card>
          <CardHeader title="Group and agent" />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Group" required error={errors.groupId} hint={group ? `Meets ${group.meetingFreq.toLowerCase()} on ${group.meetingDay} · ${members} active member(s)` : "Active groups only"}>
              <div className="flex gap-2">
                <Select
                  aria-label="Group" aria-invalid={!!errors.groupId} value={f.groupId} placeholder="Select group" className="min-w-0 flex-1"
                  onValueChange={(v) => set("groupId", v, true)}
                  options={db.groups.filter((g) => g.status === "Active").map((g) => ({ value: g.id, label: `${g.name} (${g.code})` }))}
                />
                <Button asChild variant="outline" size="icon" aria-label="Add group"><Link href="/groups/new"><Plus /></Link></Button>
              </div>
            </Field>
            <Field label="Field agent" required error={errors.agentId}>
              <Select aria-label="Field agent" aria-invalid={!!errors.agentId} value={f.agentId} onValueChange={(v) => set("agentId", v)} placeholder="Select field agent" options={staffOptions(db)} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Predefined product" description="Optional. Picking one fills the terms below; you can still edit them." />
          <CardContent>
            <Select
              aria-label="Loan product" value={f.productId} onValueChange={applyProduct} placeholder="Custom terms (no product)"
              options={db.products.filter((p) => p.active !== false).map((p) => ({ value: p.id, label: `${p.name} — ${inr(p.amount)}` }))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Uniform loan terms" description="Applied to every member." />
          <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {num_("amount", "Loan amount (₹)", { required: true })}
            {num_("rate", "Interest rate (% p.a.)", { required: true })}
            <Field label="Calculation method"><Select aria-label="Calculation method" value={f.method} onValueChange={(v) => set("method", v as BatchForm["method"])} options={METHODS} /></Field>
            <Field label="Interest collection model"><Select aria-label="Interest collection model" value={f.model} onValueChange={(v) => set("model", v as BatchForm["model"])} options={MODELS} /></Field>
            <Field label="EMI frequency"><Select aria-label="EMI frequency" value={f.freq} onValueChange={(v) => set("freq", v as BatchForm["freq"], true)} options={FREQUENCIES} /></Field>
            {num_("tenure", "Tenure (instalments)", { required: true })}
            {num_("mor", "Moratorium")}
            {num_("pf", "Processing fee (% of loan)")}
            {num_("ins", "Insurance premium (%)")}
            {num_("gst", "GST on fees (%)")}
            {num_("doc", "Document charge (%)")}
            {num_("sav", "Member savings (₹ / instalment)", { hint: "Compulsory savings collected from each member with every instalment. 0 for none." })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Dates" />
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Loan date" required error={errors.loanDate}>
                <Input type="date" aria-label="Loan date" value={f.loanDate} onChange={(e) => set("loanDate", e.target.value)} />
              </Field>
              <Field label="Disbursement date" required error={errors.disbDate}>
                <Input type="date" aria-label="Disbursement date" aria-invalid={!!errors.disbDate} value={f.disbDate} onChange={(e) => set("disbDate", e.target.value, true)} />
              </Field>
              <Field label="First EMI date" required error={errors.firstEmi} hint="Set to the group's meeting day; you can override it">
                <Input
                  type="date" aria-label="First EMI date" aria-invalid={!!errors.firstEmi} value={firstEmi}
                  onChange={(e) => { setFirstEmiTouched(true); set("firstEmi", e.target.value); }}
                />
              </Field>
            </div>
            <Field label="Remarks"><Input aria-label="Remarks" placeholder="Optional note applied to every loan in the batch" value={f.remarks} onChange={(e) => set("remarks", e.target.value)} /></Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Repayment schedule preview" description="One shared schedule: every member gets identical terms."
            actions={hasEmi && <span className="tabular text-[13px] text-muted-foreground">EMI <b className="text-foreground">{inr2(quote.emi)}</b> · interest <b className="text-foreground">{inr2(quote.totalInt)}</b> · net per member <b className="text-success">{inr2(quote.net)}</b></span>}
          />
          <CardContent>
            {quote.schedule.length ? <SchedulePreview rows={quote.schedule} principal={num(f.amount)} /> : <p className="rounded-lg border border-dashed border-border py-8 text-center text-[13px] text-muted-foreground">Enter the terms to preview the schedule.</p>}
          </CardContent>
        </Card>
      </div>

      <FormBar>
        <span className="tabular text-[13px] text-muted-foreground">
          {group ? <>{members} member(s) · total <b className="text-foreground">{inr(num(f.amount) * members)}</b></> : "Select a group"}
        </span>
        <span className="flex-1" />
        <Button asChild variant="outline"><Link href="/loans">Cancel</Link></Button>
        <Button type="submit"><Send /> Create loan requests</Button>
      </FormBar>
    </form>
  );
}
