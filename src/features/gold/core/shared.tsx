"use client";

import * as React from "react";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { acctBal } from "@/lib/engine";
import type { DB } from "@/lib/types";
import { cn, inr2 } from "@/lib/utils";
import { accountsFor, defaultAccount, MODES } from "../lib/engine";
import type { GoldLoan } from "../lib/types";

export function GoldLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function NotFound({ what, href, label }: { what: string; href: string; label: string }) {
  return (
    <Card>
      <EmptyState icon={SearchX} title={`${what} not found`} description="It may have been removed or the link is incorrect." action={<Button asChild variant="outline"><Link href={href}>{label}</Link></Button>} />
    </Card>
  );
}

export function LoanStatusBadge({ loan, repledged }: { loan: GoldLoan; repledged?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <StatusBadge status={loan.status} />
      {repledged && <Badge tone="primary">Repledged</Badge>}
    </span>
  );
}

/** Tinted summary box with KV rows. */
export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl bg-primary-soft px-4 py-3", className)}>{children}</div>;
}
export function PRow({ label, children, tone, strong }: { label: React.ReactNode; children: React.ReactNode; tone?: "danger" | "warning" | "success" | "info"; strong?: boolean }) {
  const t = { danger: "text-danger", warning: "text-warning", success: "text-success", info: "text-info" };
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1 text-sm", strong && "mt-1 border-t border-primary/20 pt-2 text-[15px] font-semibold")}>
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span className={cn("tabular text-right font-medium", strong && "font-semibold", tone && t[tone])}>{children}</span>
    </div>
  );
}

/** Loan-to-value bar: green up to 75%, amber up to the guideline cap, red above. */
export function LtvBar({ value, cap }: { value: number; cap: number }) {
  const color = value > cap ? "bg-danger" : value > 75 ? "bg-[#e0a100]" : "bg-success";
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Loan to value" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

/** Member search box (name / mobile / code) backed by a datalist. Reports the matched member id. */
export function MemberPicker({ db, memberId, onChange, error }: { db: DB; memberId: string; onChange: (id: string) => void; error?: string }) {
  const label = (m: DB["members"][number]) => `${m.name} · ${m.mobile || m.code}`;
  const [text, setText] = React.useState(() => {
    const m = db.members.find((x) => x.id === memberId);
    return m ? label(m) : "";
  });
  const id = React.useId();
  const set = (v: string) => {
    setText(v);
    const q = v.trim().toLowerCase();
    onChange(db.members.find((m) => m.active && label(m).toLowerCase() === q)?.id ?? "");
  };
  return (
    <Field label="Member" required error={error} hint="Type a name, mobile or code and pick from the list">
      <Input list={id} value={text} onChange={(e) => set(e.target.value)} autoComplete="off" placeholder="Search member" aria-invalid={!!error} />
      <datalist id={id}>{db.members.filter((m) => m.active).map((m) => <option key={m.id} value={label(m)} />)}</datalist>
    </Field>
  );
}

/** Payment mode + cash/bank account selectors with the available balance underneath. */
export function AccountPick({
  db, mode, accountId, onChange, branchId, required = true, amount, errors,
}: {
  db: DB;
  mode: string;
  accountId: string;
  onChange: (mode: string, accountId: string) => void;
  branchId?: string;
  required?: boolean;
  /** When given, the hint warns if the balance is lower. */
  amount?: number;
  errors?: { account?: string };
}) {
  const accounts = accountsFor(db, mode);
  const bal = accountId ? acctBal(db, accountId) : null;
  const short = amount !== undefined && bal !== null && bal < amount;
  return (
    <>
      <Field label="Payment mode" required>
        <Select value={mode} onValueChange={(m) => onChange(m, defaultAccount(db, m, branchId))} options={MODES.map((m) => ({ value: m, label: m }))} />
      </Field>
      <Field
        label="Cash / bank account"
        required={required}
        error={errors?.account}
        hint={bal !== null ? <span className={short ? "text-danger" : "text-success"}>{inr2(bal)} available{short ? ` — need ${inr2(amount ?? 0)}` : ""}</span> : undefined}
      >
        <Select value={accountId} onValueChange={(a) => onChange(mode, a)} placeholder="Select account" options={accounts.map((a) => ({ value: a.id, label: a.name }))} aria-invalid={!!errors?.account} />
      </Field>
    </>
  );
}
