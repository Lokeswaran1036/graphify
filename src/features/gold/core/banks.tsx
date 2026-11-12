"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Landmark, Plus } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { useDB } from "@/lib/store";
import { inr, num, uid } from "@/lib/utils";
import { bankById, gold } from "../lib/engine";
import type { GoldBank } from "../lib/types";
import { useGoldDB } from "../lib/use-gold";
import { GoldLoading, NotFound } from "./shared";

export function BanksPage() {
  const db = useGoldDB();
  if (!db) return <GoldLoading />;
  const banks = gold(db).banks;
  const toggle = (b: GoldBank) => {
    useDB.getState().update((d) => {
      const x = bankById(d, b.id);
      if (x) x.active = !x.active;
    });
    toast.success(`Bank '${b.name}' ${b.active ? "disabled" : "enabled"}`);
  };
  const cols: Column<GoldBank>[] = [
    { id: "name", header: "Bank", accessor: (r) => r.name, sortable: true, cell: (r) => <span className="font-medium">{r.name}</span> },
    { id: "branch", header: "Branch", accessor: (r) => r.branch },
    { id: "accNo", header: "Account no", accessor: (r) => r.accNo, cell: (r) => <code className="text-[13px]">{r.accNo}</code> },
    { id: "ifsc", header: "IFSC", accessor: (r) => r.ifsc, cell: (r) => <code className="text-[13px]">{r.ifsc}</code> },
    { id: "rate", header: "Int rate", align: "right", accessor: (r) => r.rate, cell: (r) => `${num(r.rate).toFixed(2)}%` },
    { id: "pf", header: "Proc fee", align: "right", accessor: (r) => r.pf, cell: (r) => `${num(r.pf).toFixed(2)}%` },
    { id: "appr", header: "Appraiser", align: "right", accessor: (r) => r.appr, cell: (r) => inr(r.appr) },
    { id: "contact", header: "Contact", accessor: (r) => r.contact, cell: (r) => r.contact || "—" },
    { id: "status", header: "Status", accessor: (r) => (r.active ? "Active" : "Inactive"), cell: (r) => <StatusBadge status={r.active ? "Active" : "Inactive"} /> },
    {
      id: "act", header: "", noExport: true,
      cell: (r) => (
        <div className="flex gap-1.5">
          <Button asChild size="sm" variant="outline"><Link href={`/gold/banks/${r.id}`}>Edit</Link></Button>
          <Button size="sm" variant="ghost" onClick={() => toggle(r)}>{r.active ? "Disable" : "Enable"}</Button>
        </div>
      ),
    },
  ];
  return (
    <>
      <PageHeader title="Bank master" description={`${banks.length} bank${banks.length === 1 ? "" : "s"} available for repledging gold.`} actions={<Button asChild><Link href="/gold/banks/new"><Plus /> Add bank</Link></Button>} />
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={cols} rows={banks} name="bank-master" searchable={false} getRowId={(r) => r.id} empty={<EmptyState icon={Landmark} title="No banks yet" description="Add the banks you repledge gold with." action={<Button asChild><Link href="/gold/banks/new">Add bank</Link></Button>} />} />
        </CardContent>
      </Card>
    </>
  );
}

const blank = (): GoldBank => ({ id: uid(), name: "", branch: "", accNo: "", holder: "", ifsc: "", rate: 0, pf: 0, appr: 0, contact: "", phone: "", active: true });
type Draft = Omit<GoldBank, "rate" | "pf" | "appr"> & { rate: number | string; pf: number | string; appr: number | string };
type Errs = Record<string, string>;

export function BankFormPage() {
  const db = useGoldDB();
  const { id } = useParams<{ id?: string }>();
  if (!db) return <GoldLoading />;
  const existing = id ? bankById(db, id) : undefined;
  if (id && !existing) return <NotFound what="Bank" href="/gold/banks" label="Back to banks" />;
  return <BankForm initial={existing ?? blank()} isNew={!existing} />;
}

function BankForm({ initial, isNew }: { initial: GoldBank; isNew: boolean }) {
  const router = useRouter();
  const [f, setF] = React.useState<Draft>(() => ({ ...initial }));
  const [errs, setErrs] = React.useState<Errs>({});
  const text = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Errs = {};
    const name = f.name.trim();
    const dup = gold(useDB.getState().db!).banks.some((x) => x.id !== f.id && x.name.toLowerCase() === name.toLowerCase() && x.branch.toLowerCase() === f.branch.trim().toLowerCase() && x.accNo === f.accNo.trim());
    if (!name) er.name = "Bank name is required";
    else if (dup) er.name = "This bank / branch / account already exists";
    if (f.ifsc && !/^[A-Za-z]{4}[A-Za-z0-9]{7}$/.test(f.ifsc.trim())) er.ifsc = "IFSC must be 11 characters (4 letters + 7 alphanumeric)";
    if (f.phone && !/^\d{10}$/.test(f.phone.trim())) er.phone = "Phone must be a 10-digit number";
    if (num(f.rate) < 0 || num(f.pf) < 0 || num(f.appr) < 0) er.rate = "Rates and fees cannot be negative";
    else if (num(f.rate) > 100 || num(f.pf) > 100) er.rate = "Interest rate and processing fee must be at most 100%";
    else if (num(f.appr) > 1e7) er.appr = "Appraiser fee must be at most 1,00,00,000";
    setErrs(er);
    if (Object.keys(er).length) return toast.error(Object.values(er)[0]);
    const out: GoldBank = { ...f, name, branch: f.branch.trim(), accNo: f.accNo.trim(), holder: f.holder.trim(), ifsc: f.ifsc.trim().toUpperCase(), rate: num(f.rate), pf: num(f.pf), appr: num(f.appr) };
    useDB.getState().update((d) => {
      const list = gold(d).banks;
      const i = list.findIndex((b) => b.id === out.id);
      if (i >= 0) list[i] = out;
      else list.push(out);
    });
    toast.success(`Bank '${out.name}' ${isNew ? "added" : "updated"}.`);
    router.push("/gold/banks");
  };

  return (
    <form onSubmit={save} noValidate>
      <PageHeader title={isNew ? "Add bank" : "Edit bank"} backHref="/gold/banks" />
      <div className="space-y-4 pb-24">
        <Card>
          <CardHeader title="Bank details" />
          <CardContent className="grid gap-4 md:grid-cols-3">
            <Field label="Bank name" required error={errs.name}><Input value={f.name} onChange={text("name")} aria-invalid={!!errs.name} /></Field>
            <Field label="Branch name"><Input value={f.branch} onChange={text("branch")} /></Field>
            <Field label="Account number"><Input value={f.accNo} onChange={text("accNo")} /></Field>
            <Field label="Account holder name"><Input value={f.holder} onChange={text("holder")} placeholder="Name as in bank account" /></Field>
            <Field label="IFSC code" error={errs.ifsc}><Input value={f.ifsc} onChange={text("ifsc")} aria-invalid={!!errs.ifsc} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Rates and fees" />
          <CardContent className="grid gap-4 md:grid-cols-3">
            <Field label="Interest rate (% p.m.)" error={errs.rate}><Input type="number" step="0.01" min="0" value={f.rate} onChange={text("rate")} aria-invalid={!!errs.rate} /></Field>
            <Field label="Processing fee (%)"><Input type="number" step="0.01" min="0" value={f.pf} onChange={text("pf")} /></Field>
            <Field label="Appraiser fee (₹)" error={errs.appr}><Input type="number" step="1" min="0" value={f.appr} onChange={text("appr")} aria-invalid={!!errs.appr} /></Field>
            <Field label="Contact person"><Input value={f.contact} onChange={text("contact")} /></Field>
            <Field label="Phone" error={errs.phone}><Input value={f.phone} onChange={text("phone")} inputMode="numeric" aria-invalid={!!errs.phone} /></Field>
            <div className="flex items-end pb-2"><CheckboxField checked={f.active} onCheckedChange={(c) => setF((x) => ({ ...x, active: c === true }))} label="Active" /></div>
          </CardContent>
        </Card>
      </div>
      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <Button asChild variant="outline"><Link href="/gold/banks">Cancel</Link></Button>
        <Button type="submit">Save bank</Button>
      </div>
    </form>
  );
}
