"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import type { DB, Member } from "@/lib/types";
import { acctBal, loanStats } from "@/lib/engine";
import { PAYMENT_MODES, accountKindsFor, memberLoans, type FullQuote, type SplitDraft } from "@/lib/domain/loan-requests";
import { cn, dshort, inr, inr2, num } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV, SectionLabel } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { LoanStatusBadge } from "./loan-status-badge";
import { accountOptions } from "../lib/options";

/** Pill-style toggle between two or three options (radio semantics). */
export function ChoiceCards<T extends string>({ value, onChange, options, name }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; hint?: string }[]; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20",
            value === o.value ? "border-primary bg-primary-soft" : "border-border bg-card hover:bg-muted",
          )}
        >
          <span className={cn("block text-sm font-medium", value === o.value && "text-primary")}>{o.label}</span>
          {o.hint && <span className="block text-xs text-muted-foreground">{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}

/** Rows of an editable list of disbursement accounts that together must equal the net amount. */
export function SplitEditor({ db, lines, net, onChange, error }: { db: DB; lines: SplitDraft[]; net: number; onChange: (l: SplitDraft[]) => void; error?: string }) {
  const total = lines.reduce((a, s) => a + num(s.amount), 0);
  const diff = net - total;
  const balanced = Math.abs(diff) < 0.5;
  const patch = (i: number, p: Partial<SplitDraft>) => onChange(lines.map((s, k) => (k === i ? { ...s, ...p } : s)));
  return (
    <div id="f-splits" className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Add one line per account the money actually moved through. The lines must add up to the full net amount; the single account chosen above is ignored while this is on.
      </p>
      {lines.map((s, i) => (
        <div key={i} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[110px_1fr_120px_1fr_auto]">
          <Select aria-label={`Line ${i + 1} payment mode`} value={s.mode} onValueChange={(v) => patch(i, { mode: v, accountId: "" })} options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} />
          <Select aria-label={`Line ${i + 1} account`} value={s.accountId} onValueChange={(v) => patch(i, { accountId: v })} placeholder="Select account" options={accountOptions(db, accountKindsFor(s.mode), true)} />
          <Input aria-label={`Line ${i + 1} amount`} type="number" inputMode="decimal" min={0} placeholder="Amount" value={s.amount} onChange={(e) => patch(i, { amount: e.target.value })} className="tabular" />
          <Input aria-label={`Line ${i + 1} reference`} placeholder="UTR / cheque no" value={s.ref} onChange={(e) => patch(i, { ref: e.target.value })} />
          <Button variant="ghost" size="icon" aria-label={`Remove line ${i + 1}`} onClick={() => onChange(lines.filter((_, k) => k !== i))}><Trash2 /></Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => onChange([...lines, { mode: "Cash", accountId: "", amount: "", ref: "" }])}><Plus /> Add line</Button>
        <span className={cn("tabular text-[13px] font-medium", balanced ? "text-success" : "text-danger")}>
          {balanced ? `Lines total ${inr2(total)} · balanced` : `Lines total ${inr2(total)} · ${inr2(Math.abs(diff))} ${diff > 0 ? "short of" : "over"} ${inr2(net)}`}
        </span>
      </div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}

/** Internal credit score from repayment history (same formula as the legacy app). */
function creditScore(active: number, closed: number, withOverdue: number) {
  return Math.max(300, Math.min(900, 750 - withOverdue * 80 - Math.max(0, active - 2) * 25 + closed * 10));
}

/** Previous loans of the chosen member, with their outstanding amounts. */
export function MemberHistory({ db, member }: { db: DB; member: Member }) {
  const mine = memberLoans(db, member.id);
  const active = mine.filter((l) => l.status === "Active");
  const closed = mine.filter((l) => l.status === "Closed");
  const stats = active.map((l) => loanStats(db, l));
  const out = stats.reduce((a, s) => a + s.out, 0);
  const interest = stats.reduce((a, s) => a + s.outInt, 0);
  const row = (l: (typeof mine)[number]) => {
    const s = loanStats(db, l);
    return (
      <tr key={l.id} className="border-t border-border/70">
        <td className="px-3 py-2"><Link href={`/loans/${l.id}`} className="font-medium text-primary hover:underline">{l.no}</Link></td>
        <td className="px-3 py-2">{dshort(l.disbDate)}</td>
        <td className="px-3 py-2 text-right">{inr(l.amount)}</td>
        <td className="px-3 py-2 text-right">{inr2(s.out)}</td>
        <td className={cn("px-3 py-2 text-right", s.outInt && "text-danger")}>{inr2(s.outInt)}</td>
      </tr>
    );
  };
  return (
    <Card>
      <CardHeader title="Recent loan history" description={`${member.name} · ${active.length} active, ${closed.length} closed`} />
      <CardContent>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="tabular w-full text-[13px]">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Loan no</th>
                <th className="px-3 py-2 text-left font-semibold">Date</th>
                <th className="px-3 py-2 text-right font-semibold">Loan amt</th>
                <th className="px-3 py-2 text-right font-semibold">Outstanding</th>
                <th className="px-3 py-2 text-right font-semibold">Interest due</th>
              </tr>
            </thead>
            <tbody>
              {active.length > 0 && <tr className="bg-success-soft/60"><td colSpan={5} className="px-3 py-1.5 text-xs font-semibold text-success">MFI active ({active.length})</td></tr>}
              {active.map(row)}
              {active.length > 0 && (
                <tr className="border-t border-border font-semibold">
                  <td className="px-3 py-2" colSpan={3}>Total outstanding</td>
                  <td className="px-3 py-2 text-right">{inr2(out)}</td>
                  <td className="px-3 py-2 text-right text-danger">{inr2(interest)}</td>
                </tr>
              )}
              {closed.length > 0 && <tr className="bg-warning-soft/60"><td colSpan={5} className="px-3 py-1.5 text-xs font-semibold text-warning">MFI closed ({closed.length})</td></tr>}
              {closed.map(row)}
              {mine.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">No previous loans</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/** Credit score, Aadhaar and PAN checks, folded away until opened. */
export function Verifications({ db, member }: { db: DB; member?: Member }) {
  const mine = member ? memberLoans(db, member.id) : [];
  const active = mine.filter((l) => l.status === "Active");
  const closed = mine.filter((l) => l.status === "Closed");
  const overdue = active.filter((l) => loanStats(db, l).overdue > 0).length;
  const score = creditScore(active.length, closed.length, overdue);
  const item = (title: string, body: React.ReactNode) => (
    <details className="group border-t border-border first:border-t-0">
      <summary className="flex cursor-pointer list-none items-center justify-between py-3 text-sm font-medium">
        {title}
        <span className="text-xs text-muted-foreground group-open:hidden">Show</span>
        <span className="hidden text-xs text-muted-foreground group-open:inline">Hide</span>
      </summary>
      <div className="pb-3 text-[13px]">{member ? body : <span className="text-muted-foreground">Pick a member first.</span>}</div>
    </details>
  );
  return (
    <Card>
      <CardContent className="pt-1">
        {item("Credit score check", (
          <span className="flex flex-wrap items-center gap-2">
            Internal credit score <b className="tabular">{score}</b>
            <Badge tone={score >= 700 ? "success" : score >= 600 ? "warning" : "danger"}>{score >= 700 ? "Good" : score >= 600 ? "Fair" : "Poor"}</Badge>
            <span className="text-muted-foreground">from repayment history: {active.length} active, {closed.length} closed, {overdue} with overdue</span>
          </span>
        ))}
        {item("Aadhaar verification (eKYC)", member?.aadhaar ? (
          <span className="flex flex-wrap items-center gap-2">Aadhaar on file <b>{member.aadhaar}</b><Badge tone="warning">Masked: verify in KYC review</Badge></span>
        ) : (
          <span className="flex items-center gap-2"><Badge tone="danger">Not on file</Badge> Add the Aadhaar number from the member profile.</span>
        ))}
        {item("PAN verification", member?.pan ? (
          <span className="flex flex-wrap items-center gap-2">PAN on file <b>{member.pan}</b>{/^[A-Z]{5}\d{4}[A-Z]$/.test(member.pan) ? <Badge tone="success">Valid format</Badge> : <Badge tone="danger">Invalid format</Badge>}</span>
        ) : (
          <span className="flex items-center gap-2"><Badge tone="danger">Not on file</Badge> Add the PAN from the member profile.</span>
        ))}
      </CardContent>
    </Card>
  );
}

/** Product values as chosen, shown after a predefined product is picked. */
export function ProductSummary({ items }: { items: [string, string][] }) {
  return (
    <div className="rounded-lg border border-primary/20 bg-primary-soft/60 p-3.5">
      <Badge tone="primary" className="mb-2.5 text-[10px] tracking-wide">PREDEFINED PRODUCT · VALUES PRE-FILLED, EDIT IF NEEDED</Badge>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
        {items.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="text-[13px] font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Right-hand live preview: EMI, net-disbursement breakdown, member at a glance and the form checklist. */
export function PreviewPanel({ db, quote, amount, member, checklist }: { db: DB; quote: FullQuote; amount: number; member?: Member; checklist: [string, boolean][] }) {
  const mine = member ? memberLoans(db, member.id) : [];
  const active = mine.filter((l) => l.status === "Active");
  const stats = active.map((l) => loanStats(db, l));
  const done = checklist.filter((c) => c[1]).length;
  return (
    <aside className="space-y-4 lg:sticky lg:top-20" aria-label="Live preview">
      <Card className="overflow-hidden">
        <div className="bg-primary px-5 py-4 text-primary-foreground">
          <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">Live preview · EMI amount</p>
          <p className="tabular mt-1 text-3xl font-semibold tracking-tight">{quote.emi ? inr2(quote.emi) : "—"}</p>
          <p className="text-xs opacity-80">{quote.emi ? `Total interest ${inr2(quote.totalInt)} · total payable ${inr(quote.totalPayable)}` : "Enter loan terms to preview"}</p>
        </div>
        <CardContent className="pt-4">
          <SectionLabel className="mb-1">Net disbursement</SectionLabel>
          <KV label="Loan amount">{inr(amount)}</KV>
          <KV label="− Processing fee"><span className="text-muted-foreground">{inr(quote.pf)}</span></KV>
          <KV label="− Insurance"><span className="text-muted-foreground">{inr(quote.ins)}</span></KV>
          <KV label="− Document charge"><span className="text-muted-foreground">{inr(quote.doc)}</span></KV>
          <KV label="− GST on fees"><span className="text-muted-foreground">{inr(quote.gst)}</span></KV>
          <KV label="− Advance interest"><span className="text-muted-foreground">{inr(quote.advInt)}</span></KV>
          <KV label="= Net disbursed" className="mt-1 border-t border-border pt-2.5 font-semibold"><span className={cn("text-base", quote.net > 0 ? "text-success" : amount > 0 ? "text-danger" : "text-foreground")}>{inr(quote.net)}</span></KV>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-4">
          <SectionLabel className="mb-1">Member at a glance</SectionLabel>
          {member ? (
            <>
              <KV label="Total outstanding">{inr(stats.reduce((a, s) => a + s.out, 0))}</KV>
              <KV label="Interest due">{inr(stats.reduce((a, s) => a + s.outInt, 0))}</KV>
              <KV label="Active loans">{active.length}</KV>
              <KV label="Closed loans">{mine.filter((l) => l.status === "Closed").length}</KV>
              <KV label="KYC"><LoanStatusBadge status={member.kyc} /></KV>
            </>
          ) : (
            <p className="text-[13px] text-muted-foreground">Pick a member to see their outstanding, interest due and loan counts.</p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-4">
          <SectionLabel className="mb-2 flex items-center justify-between">Form checklist <span className="tabular normal-case">{done}/{checklist.length}</span></SectionLabel>
          <ul className="space-y-1.5">
            {checklist.map(([label, ok]) => (
              <li key={label} className={cn("flex items-center gap-2 text-[13px]", ok ? "text-foreground" : "text-muted-foreground")}>
                {ok ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4" />} {label}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </aside>
  );
}

/** Available balance of the selected account against the net amount. */
export function BalanceHint({ db, accountId, net }: { db: DB; accountId: string; net: number }) {
  const acc = db.accounts.find((a) => a.id === accountId);
  if (!acc) return null;
  const bal = acctBal(db, acc.id);
  return (
    <p className={cn("tabular text-xs font-medium", bal >= net ? "text-success" : "text-danger")}>
      {acc.name}: {inr2(bal)} {acc.kind === "Cash" ? "cash " : ""}available{bal < net ? " — not enough for this loan" : ""}
    </p>
  );
}
