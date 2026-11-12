"use client";

import * as React from "react";
import { useDB, useData } from "@/lib/store";
import { Field, Input, Select } from "@/components/ui/form";

/** A filter value that survives page changes (stored in `db.nav` like the legacy app did). */
export function useNavState<T extends object>(key: string, initial: T): [T, (patch: Partial<T>) => void, () => void] {
  const db = useData();
  const stored = db.nav?.[key] as T | undefined;
  const value = React.useMemo(() => ({ ...initial, ...(stored ?? {}) }), [stored]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = React.useCallback(
    (patch: Partial<T>) =>
      useDB.getState().update((d) => {
        d.nav ??= {};
        d.nav[key] = { ...(d.nav[key] ?? initial), ...patch };
      }),
    [key], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const reset = React.useCallback(
    () =>
      useDB.getState().update((d) => {
        d.nav ??= {};
        d.nav[key] = { ...initial };
      }),
    [key], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return [value, set, reset];
}

export function DateField({ label, value, onChange, max, min }: { label: string; value: string; onChange: (v: string) => void; max?: string; min?: string }) {
  return (
    <Field label={label}>
      <Input type="date" value={value} max={max} min={min} onChange={(e) => onChange(e.target.value)} aria-label={label} />
    </Field>
  );
}

export function BranchField({ value, onChange, placeholder = "All branches" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const db = useData();
  return (
    <Field label="Branch">
      <Select value={value} onValueChange={onChange} placeholder={placeholder} options={db.branches.map((b) => ({ value: b.id, label: b.name }))} aria-label="Branch" />
    </Field>
  );
}
