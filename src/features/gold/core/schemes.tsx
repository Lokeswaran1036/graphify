"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Checkbox, CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { useDB } from "@/lib/store";
import { num } from "@/lib/utils";
import { CALC_TYPES, DAY_COUNTS, gold, INT_TYPES, newScheme, ROUND_OPTS, schemeById, SLAB_MODES } from "../lib/engine";
import type { GoldScheme } from "../lib/types";
import { useGoldDB } from "../lib/use-gold";
import { GoldLoading, NotFound } from "./shared";

export function SchemesPage() {
  const db = useGoldDB();
  if (!db) return <GoldLoading />;
  const rows = gold(db).schemes;
  const cols: Column<GoldScheme>[] = [
    { id: "name", header: "Scheme", accessor: (r) => r.name, sortable: true, cell: (r) => (<><Link href={`/gold/schemes/${r.id}`} className="font-medium text-primary hover:underline">{r.name}</Link><div className="text-xs text-muted-foreground">{r.desc}</div></>) },
    { id: "rate", header: "Rate % p.a.", align: "right", accessor: (r) => r.rate, sortable: true, cell: (r) => `${num(r.rate).toFixed(2)}%` },
    { id: "type", header: "Interest type", accessor: (r) => r.type },
    { id: "calc", header: "Calculation", accessor: (r) => (r.calc.startsWith("Flat") ? "Flat" : "Reducing"), cell: (r) => <Badge tone="info">{r.calc.startsWith("Flat") ? "Flat" : "Reducing"}</Badge> },
    { id: "day", header: "Day count", accessor: (r) => (r.dayCount.startsWith("Strict") ? "Strict" : "Act/365"), cell: (r) => <Badge>{r.dayCount.startsWith("Strict") ? "Strict" : "Act/365"}</Badge> },
    { id: "slab", header: "Slabs", accessor: (r) => (r.slabOn ? r.slabs.filter((s) => s.on).length : 0), cell: (r) => (r.slabOn ? <Badge tone="primary">Slab ({r.slabs.filter((s) => s.on).length})</Badge> : <span className="text-muted-foreground">Fixed</span>) },
    { id: "ltv", header: "LTV %", align: "right", accessor: (r) => r.ltv, sortable: true, cell: (r) => `${num(r.ltv).toFixed(2)}%` },
    { id: "status", header: "Status", accessor: (r) => (r.active ? "Active" : "Inactive"), cell: (r) => <StatusBadge status={r.active ? "Active" : "Inactive"} /> },
    { id: "act", header: "", noExport: true, cell: (r) => <Button asChild size="sm" variant="outline"><Link href={`/gold/schemes/${r.id}`}>Edit</Link></Button> },
  ];
  return (
    <>
      <PageHeader title="Gold loan schemes" description="Interest, slabs, LTV limits, penalty and fees applied when a loan is created." actions={<Button asChild><Link href="/gold/schemes/new"><Plus /> New scheme</Link></Button>} />
      <Card><CardContent className="pt-4"><DataTable columns={cols} rows={rows} name="gold-schemes" searchable={false} getRowId={(r) => r.id} /></CardContent></Card>
    </>
  );
}

type Errs = Record<string, string>;
type NumKey = "rate" | "minInt" | "preClosePct" | "lockIn" | "ltv" | "minAmt" | "maxAmt" | "minDays" | "maxDays" | "penalty" | "grace" | "pf";
type SlabDraft = { name: string; from: number | string; to: number | string; rate: number | string; on: boolean };
/** Form state: numeric fields stay as typed text until saved. */
type Draft = Omit<GoldScheme, NumKey | "slabs"> & { [K in NumKey]: number | string } & { slabs: SlabDraft[] };

export function SchemeFormPage() {
  const db = useGoldDB();
  const { id } = useParams<{ id?: string }>();
  if (!db) return <GoldLoading />;
  const existing = id ? schemeById(db, id) : undefined;
  if (id && !existing) return <NotFound what="Scheme" href="/gold/schemes" label="Back to schemes" />;
  return <SchemeForm initial={existing ?? newScheme()} isNew={!existing} />;
}

function SchemeForm({ initial, isNew }: { initial: GoldScheme; isNew: boolean }) {
  const router = useRouter();
  const [f, setF] = React.useState<Draft>(() => structuredClone(initial));
  const [errs, setErrs] = React.useState<Errs>({});
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setF((x) => ({ ...x, [k]: v }));
  const numField = (k: NumKey) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value);
  const setSlab = (i: number, patch: Partial<SlabDraft>) => set("slabs", f.slabs.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Errs = {};
    const dup = gold(useDB.getState().db!).schemes.some((s) => s.id !== f.id && s.name.toLowerCase() === f.name.trim().toLowerCase());
    if (!f.name.trim()) er.name = "Scheme name is required";
    else if (dup) er.name = "A scheme with this name already exists";
    if (num(f.rate) < 0) er.rate = "Interest rate cannot be negative";
    if (!(num(f.ltv) > 0 && num(f.ltv) <= 100)) er.ltv = "LTV ratio must be between 1 and 100";
    if (num(f.minAmt) > num(f.maxAmt)) er.minAmt = "Min loan amount cannot exceed the max loan amount";
    if (num(f.minDays) > num(f.maxDays)) er.minDays = "Min period cannot exceed the max period";
    if (f.slabOn) {
      const on = f.slabs.filter((s) => s.on).map((s) => ({ ...s, from: num(s.from), to: num(s.to) })).sort((a, b) => a.from - b.from);
      for (let i = 0; i < on.length && !er.slabs; i++) {
        if (on[i].from > on[i].to) er.slabs = `Slab ${i + 1}: "From day" must not exceed "To day"`;
        else if (i && on[i].from <= on[i - 1].to) er.slabs = "Interest slabs must not overlap";
        else if (i && on[i].from > on[i - 1].to + 1) er.slabs = `Gap in slabs between day ${on[i - 1].to} and ${on[i].from}`;
      }
      if (!er.slabs && on.length && on[0].from !== 0) er.slabs = "The first slab must start from day 0";
    }
    setErrs(er);
    if (Object.keys(er).length) return toast.error(Object.values(er)[0]);
    const out: GoldScheme = {
      ...f, name: f.name.trim(), rate: num(f.rate), minInt: f.minInt === "" ? "" : num(f.minInt), preClosePct: num(f.preClosePct), lockIn: num(f.lockIn),
      ltv: num(f.ltv), minAmt: num(f.minAmt), maxAmt: num(f.maxAmt), minDays: num(f.minDays), maxDays: num(f.maxDays), penalty: num(f.penalty), grace: num(f.grace), pf: num(f.pf),
      slabs: f.slabs.map((s) => ({ ...s, from: num(s.from), to: num(s.to), rate: num(s.rate) })),
    };
    useDB.getState().update((d) => {
      const list = gold(d).schemes;
      const i = list.findIndex((s) => s.id === out.id);
      if (i >= 0) list[i] = out;
      else list.push(out);
    });
    toast.success(`Scheme "${out.name}" saved`);
    router.push("/gold/schemes");
  };

  return (
    <form onSubmit={save} noValidate>
      <PageHeader title={isNew ? "New scheme" : "Edit scheme"} backHref="/gold/schemes" />
      <div className="space-y-4 pb-24">
        <Card>
          <CardHeader title="Basic details" />
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Field label="Scheme name" required error={errs.name}><Input value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errs.name} /></Field>
            <Field label="Description"><Input value={f.desc} onChange={(e) => set("desc", e.target.value)} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Interest configuration" />
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Base interest rate (% p.a.)" required hint="Used when slab-based interest is off" error={errs.rate}><Input type="number" step="0.01" min="0" value={f.rate} onChange={numField("rate")} aria-invalid={!!errs.rate} /></Field>
              <Field label="Interest type"><Select value={f.type} onValueChange={(v) => set("type", v)} options={INT_TYPES.map((v) => ({ value: v, label: v }))} /></Field>
              <Field label="Calculation type"><Select value={f.calc} onValueChange={(v) => set("calc", v)} options={CALC_TYPES.map((v) => ({ value: v, label: v }))} /></Field>
              <Field label="Day count method"><Select value={f.dayCount} onValueChange={(v) => set("dayCount", v)} options={DAY_COUNTS.map((v) => ({ value: v, label: v }))} /></Field>
              <Field label="Interest rounding"><Select value={f.rounding} onValueChange={(v) => set("rounding", v)} options={ROUND_OPTS.map((v) => ({ value: v, label: v }))} /></Field>
              <Field label="Minimum interest (₹)" hint="Leave blank for no minimum"><Input type="number" min="0" step="1" value={f.minInt} onChange={numField("minInt")} /></Field>
            </div>
            <CheckboxField checked={f.slabOn} onCheckedChange={(c) => set("slabOn", c === true)} label="Enable slab-based interest" hint="Different rates for different loan-age brackets. The base rate above is ignored when enabled." />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Interest slabs" description="Slabs must cover all ages without gaps or overlaps. Use 9999 for an open-ended upper limit." actions={<Button type="button" size="sm" variant="outline" onClick={() => set("slabs", [...f.slabs, { name: "", from: f.slabs.length ? num(f.slabs[f.slabs.length - 1].to) + 1 : 0, to: 999, rate: num(f.rate), on: true }])}><Plus /> Add slab</Button>} />
          <CardContent className="space-y-3">
            <Field label="Slab calculation mode" className="max-w-sm"><Select value={f.slabMode} onValueChange={(v) => set("slabMode", v)} options={SLAB_MODES.map((v) => ({ value: v, label: v }))} /></Field>
            {errs.slabs && <p role="alert" className="text-sm text-danger">{errs.slabs}</p>}
            {f.slabs.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No slabs defined</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="text-left text-xs text-muted-foreground"><th className="pb-1 pr-2 font-medium">Slab name</th><th className="pb-1 pr-2 font-medium">From day</th><th className="pb-1 pr-2 font-medium">To day</th><th className="pb-1 pr-2 font-medium">Rate %</th><th className="pb-1 pr-2 font-medium">Active</th><th /></tr></thead>
                  <tbody>
                    {f.slabs.map((s, i) => (
                      <tr key={i}>
                        <td className="py-1 pr-2"><Input aria-label={`Slab ${i + 1} name`} placeholder="e.g. 0–3 months" value={s.name} onChange={(e) => setSlab(i, { name: e.target.value })} /></td>
                        <td className="py-1 pr-2"><Input aria-label={`Slab ${i + 1} from day`} type="number" min="0" value={s.from} onChange={(e) => setSlab(i, { from: e.target.value })} /></td>
                        <td className="py-1 pr-2"><Input aria-label={`Slab ${i + 1} to day`} type="number" min="0" value={s.to} onChange={(e) => setSlab(i, { to: e.target.value })} /></td>
                        <td className="py-1 pr-2"><Input aria-label={`Slab ${i + 1} rate`} type="number" min="0" step="0.01" value={s.rate} onChange={(e) => setSlab(i, { rate: e.target.value })} /></td>
                        <td className="py-1 pr-2"><Checkbox aria-label={`Slab ${i + 1} active`} checked={s.on} onCheckedChange={(c) => setSlab(i, { on: c === true })} /></td>
                        <td className="py-1"><Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove slab ${i + 1}`} onClick={() => set("slabs", f.slabs.filter((_, k) => k !== i))}><Trash2 /></Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Pre-closure" />
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Field label="Pre-closure charge (%)" hint="% of outstanding principal charged on pre-closure (0 = no charge)"><Input type="number" min="0" step="0.01" value={f.preClosePct} onChange={numField("preClosePct")} /></Field>
            <Field label="Minimum lock-in (days)" hint="Charge is waived once loan age exceeds this (0 = always charge)"><Input type="number" min="0" step="1" value={f.lockIn} onChange={numField("lockIn")} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Loan limits and penalty" />
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="LTV ratio (%)" required error={errs.ltv}><Input type="number" min="1" max="100" step="0.01" value={f.ltv} onChange={numField("ltv")} aria-invalid={!!errs.ltv} /></Field>
              <Field label="Min loan amount (₹)" error={errs.minAmt}><Input type="number" min="0" step="1" value={f.minAmt} onChange={numField("minAmt")} aria-invalid={!!errs.minAmt} /></Field>
              <Field label="Max loan amount (₹)"><Input type="number" min="0" step="1" value={f.maxAmt} onChange={numField("maxAmt")} /></Field>
              <Field label="Min period (days)" error={errs.minDays}><Input type="number" min="1" step="1" value={f.minDays} onChange={numField("minDays")} aria-invalid={!!errs.minDays} /></Field>
              <Field label="Max period (days)"><Input type="number" min="1" step="1" value={f.maxDays} onChange={numField("maxDays")} /></Field>
              <Field label="Penalty rate (% p.a.)"><Input type="number" min="0" step="0.01" value={f.penalty} onChange={numField("penalty")} /></Field>
              <Field label="Grace period (days)"><Input type="number" min="0" step="1" value={f.grace} onChange={numField("grace")} /></Field>
              <Field label="Processing fee" hint="Deducted at disbursement">
                <div className="flex gap-2">
                  <Input aria-label="Processing fee amount" type="number" min="0" step="0.01" value={f.pf} onChange={numField("pf")} />
                  <Select aria-label="Processing fee type" className="w-36" value={f.pfType} onValueChange={(v) => set("pfType", v)} options={["% of Loan", "Flat ₹"].map((v) => ({ value: v, label: v }))} />
                </div>
              </Field>
            </div>
            <div className="flex flex-wrap gap-6">
              <CheckboxField checked={f.allowEmi} onCheckedChange={(c) => set("allowEmi", c === true)} label="Allow EMI" />
              <CheckboxField checked={f.active} onCheckedChange={(c) => set("active", c === true)} label="Active" />
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <Button asChild variant="outline"><Link href="/gold/schemes">Cancel</Link></Button>
        <Button type="submit">Save scheme</Button>
      </div>
    </form>
  );
}
