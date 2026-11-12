"use client";

import * as React from "react";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">;

/** Labelled numeric text input; the value stays text while the user types. */
export function NumField({
  label, value, onChange, error, hint, required, className, step = "any", ...rest
}: InputProps & { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: React.ReactNode; required?: boolean }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      <Input type="number" inputMode="decimal" step={step} min={0} aria-label={label} aria-invalid={!!error} value={value} onChange={(e) => onChange(e.target.value)} className="tabular" {...rest} />
    </Field>
  );
}

/** A fee amount with the unit it is entered in (percentage or flat). */
export function FeeField({
  label, value, type, types, onValue, onType, error, hint,
}: { label: string; value: string; type: string; types: readonly string[]; onValue: (v: string) => void; onType: (v: string) => void; error?: string; hint?: React.ReactNode }) {
  return (
    <Field label={label} hint={hint} error={error}>
      <div className="flex gap-2">
        <Input type="number" inputMode="decimal" step="any" min={0} aria-label={label} aria-invalid={!!error} value={value} onChange={(e) => onValue(e.target.value)} className="tabular min-w-0 flex-1" />
        <Select aria-label={`${label} type`} value={type} onValueChange={onType} options={types.map((t) => ({ value: t, label: t }))} className="w-32" />
      </div>
    </Field>
  );
}

/** Bar pinned to the bottom of a long form. */
export function FormBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("sticky bottom-3 z-20 mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-[var(--shadow-pop)] backdrop-blur", className)}>
      {children}
    </div>
  );
}

/** Message shown when a record id in the address does not exist. */
export function NotFound({ what, href, label }: { what: string; href: string; label: string }) {
  return (
    <Card>
      <EmptyState icon={SearchX} title={`${what} not found`} description="It may have been removed, or the link is wrong." action={<Button asChild variant="outline"><Link href={href}>{label}</Link></Button>} />
    </Card>
  );
}
