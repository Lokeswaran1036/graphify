"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { DB } from "@/lib/types";
import { addPeriod, branchName, memberOf } from "@/lib/engine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, SectionLabel } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { run } from "@/lib/actions";
import { useDB } from "@/lib/store";
import { inr, money, num } from "@/lib/utils";
import { gold, itemsWeight, outP } from "../lib/engine";
import { fx, withGold } from "../registers/bits";
import { batchFee, createBatch, repledgeable } from "./lib";

const PF_TYPES = ["% of Amt", "Flat ₹"];

function BatchNew({ db }: { db: DB }) {
  const router = useRouter();
  const pre = useSearchParams().get("loan") ?? "";
  const avail = React.useMemo(() => repledgeable(db), [db]);
  const [sel, setSel] = React.useState<Set<string>>(() => new Set(avail.some((l) => l.id === pre) ? [pre] : []));
  const [q, setQ] = React.useState("");
  const [branch, setBranch] = React.useState("");
  const [f, setF] = React.useState({
    bankId: "", bankName: "", bankBranch: "", accNo: "", holder: "", date: db.businessDate, due: addPeriod(db.businessDate, "Monthly", 6),
    rate: "1", amount: "", pf: "0", pfType: PF_TYPES[0], appr: "0", packet: "", remarks: "",
  });
  const [amountEdited, setAmountEdited] = React.useState(false);
  const [err, setErr] = React.useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((o) => ({ ...o, [k]: v }));

  const chosen = avail.filter((l) => sel.has(l.id));
  const out = chosen.reduce((a, l) => a + outP(l), 0);
  const amount = amountEdited ? f.amount : out ? String(out) : "";
  const fee = batchFee(num(amount), f.pf, f.pfType);
  const rows = avail.filter((l) => {
    const m = memberOf(db, l.memberId);
    return (!branch || l.branchId === branch) && (!q || `${l.no}${m?.name ?? ""}${m?.mobile ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  });
  const toggle = (id: string, on: boolean) => setSel((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const allShown = rows.length > 0 && rows.every((l) => sel.has(l.id));

  const pickBank = (id: string) => {
    const b = gold(db).banks.find((x) => x.id === id);
    if (!b) return set("bankId", "");
    setF((o) => ({ ...o, bankId: b.id, bankName: b.name, bankBranch: b.branch, accNo: b.accNo, holder: b.holder, rate: String(b.rate), pf: String(b.pf), appr: String(b.appr), pfType: PF_TYPES[0] }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!f.bankName.trim() && sel.size) setErr("This field is required.");
    const b = run(() => useDB.getState().update((d) => createBatch(d, {
      loanIds: [...sel], bankId: f.bankId, bankName: f.bankName, bankBranch: f.bankBranch, accNo: f.accNo, holder: f.holder, date: f.date, due: f.due,
      rate: num(f.rate), amount: money(num(amount)), pf: num(f.pf), pfType: f.pfType, appr: money(num(f.appr)), packet: f.packet, remarks: f.remarks,
    })));
    if (!b) return;
    toast.success(`Repledge batch ${b.no} created. Awaiting bank activation.`);
    router.push(`/gold/batches/${b.id}`);
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader backHref="/gold/batches" title="Create repledge batch" description="Pick the loans to pledge with a bank, then enter the bank terms." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader title="Step 1 — Select loans" description="Active gold loans that are not already repledged." />
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by loan no, member, mobile…" aria-label="Search loans" />
              <Select value={branch} onValueChange={setBranch} placeholder="All branches" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} aria-label="Branch" />
            </div>
            <div className="max-h-96 overflow-auto rounded-xl border border-border">
              <table className="tabular w-full min-w-[560px] text-sm">
                <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-left">
                      <Checkbox checked={allShown} onCheckedChange={(c) => setSel((s) => { const n = new Set(s); rows.forEach((l) => (c === true ? n.add(l.id) : n.delete(l.id))); return n; })} aria-label="Select all shown loans" />
                    </th>
                    <th className="px-3 py-2.5 text-left font-semibold">Loan</th><th className="px-3 py-2.5 text-left font-semibold">Member</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Outstanding</th><th className="px-3 py-2.5 text-right font-semibold">Gold (g)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Rate</th><th className="px-3 py-2.5 text-left font-semibold">Branch</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">No eligible loans (active, not already repledged)</td></tr>}
                  {rows.map((l) => {
                    const m = memberOf(db, l.memberId);
                    return (
                      <tr key={l.id} className={sel.has(l.id) ? "bg-primary-soft/50" : undefined}>
                        <td className="border-t border-border px-3 py-2"><Checkbox checked={sel.has(l.id)} onCheckedChange={(c) => toggle(l.id, c === true)} aria-label={`Select ${l.no}`} /></td>
                        <td className="border-t border-border px-3 py-2 font-semibold text-primary">{l.no}</td>
                        <td className="border-t border-border px-3 py-2">{m?.name}<div className="text-xs text-muted-foreground">{m?.mobile}</div></td>
                        <td className="border-t border-border px-3 py-2 text-right font-semibold text-danger">{inr(outP(l))}</td>
                        <td className="border-t border-border px-3 py-2 text-right">{fx(itemsWeight(l.items))}</td>
                        <td className="border-t border-border px-3 py-2 text-right">{num(l.rate).toFixed(2)}%</td>
                        <td className="border-t border-border px-3 py-2">{branchName(db, l.branchId)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl bg-primary-soft px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Selected loans <b className="tabular ml-1 text-base text-foreground">{chosen.length}</b></span>
              <span>Total outstanding <b className="tabular ml-1 text-base text-danger">{inr(out)}</b></span>
              <span>Total gold <b className="tabular ml-1 text-base text-primary">{fx(chosen.reduce((a, l) => a + itemsWeight(l.items), 0))}g</b></span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Step 2 — Batch details" />
          <CardContent className="space-y-4">
            <SectionLabel>Bank selection</SectionLabel>
            <Field label="Select bank (auto-fill)">
              <Select value={f.bankId} onValueChange={pickBank} placeholder="Select from bank master" options={gold(db).banks.filter((b) => b.active).map((b) => ({ value: b.id, label: `${b.name} · ${b.branch}` }))} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Bank name" required error={err}><Input value={f.bankName} aria-invalid={!!err} onChange={(e) => set("bankName", e.target.value)} /></Field>
              <Field label="Bank branch"><Input value={f.bankBranch} onChange={(e) => set("bankBranch", e.target.value)} /></Field>
              <Field label="Account no"><Input value={f.accNo} onChange={(e) => set("accNo", e.target.value)} /></Field>
              <Field label="Account holder name"><Input value={f.holder} onChange={(e) => set("holder", e.target.value)} placeholder="As per bank records" /></Field>
            </div>
            <SectionLabel className="pt-1">Terms</SectionLabel>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Repledge date" required><Input type="date" value={f.date} max={db.businessDate} onChange={(e) => set("date", e.target.value)} /></Field>
              <Field label="Due date" required><Input type="date" value={f.due} onChange={(e) => set("due", e.target.value)} /></Field>
              <Field label="Bank interest rate (% p.m.)" required><Input type="number" min={0} step="0.01" value={f.rate} onChange={(e) => set("rate", e.target.value)} /></Field>
              <Field label="Repledge amount (₹)" required hint="Editable — defaults to total outstanding"><Input type="number" min={1} step={1} value={amount} onChange={(e) => { setAmountEdited(true); set("amount", e.target.value); }} /></Field>
              <Field label="Processing fee" hint={`Effective fee: ${inr(fee)}`}>
                <div className="flex gap-2">
                  <Input type="number" min={0} step="0.01" value={f.pf} onChange={(e) => set("pf", e.target.value)} aria-label="Processing fee value" />
                  <Select className="w-28" value={f.pfType} onValueChange={(v) => set("pfType", v)} options={PF_TYPES.map((t) => ({ value: t, label: t }))} aria-label="Processing fee type" />
                </div>
              </Field>
              <Field label="Appraiser fee (₹)"><Input type="number" min={0} step={1} value={f.appr} onChange={(e) => set("appr", e.target.value)} /></Field>
              <Field label="Gold packet no (assigned by bank)" className="sm:col-span-2"><Input value={f.packet} onChange={(e) => set("packet", e.target.value)} placeholder="e.g. PKT-2026-001" /></Field>
            </div>
            <Field label="Remarks"><Textarea rows={2} value={f.remarks} onChange={(e) => set("remarks", e.target.value)} /></Field>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="submit">Create batch</Button>
              <Badge tone="neutral">{sel.size} loans · {inr(num(amount))} · fees {inr(fee + num(f.appr))}</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}

const Gated = withGold(BatchNew);
export default function BatchNewPage() {
  return <React.Suspense fallback={null}><Gated /></React.Suspense>;
}
