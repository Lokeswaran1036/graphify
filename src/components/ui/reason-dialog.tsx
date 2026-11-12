"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/form";

/**
 * Asks for a short written reason. `onSubmit` returns true when the action went through (the dialog then closes);
 * on false it stays open so the person can fix the problem.
 */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  label = "Reason",
  confirmLabel = "Submit",
  tone = "default",
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  label?: string;
  confirmLabel?: string;
  tone?: "default" | "danger";
  onSubmit: (reason: string) => boolean | Promise<boolean>;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{open && <ReasonForm {...{ onClose, title, description, label, confirmLabel, tone, onSubmit }} />}</DialogContent>
    </Dialog>
  );
}

function ReasonForm({ onClose, title, description, label, confirmLabel, tone, onSubmit }: Omit<React.ComponentProps<typeof ReasonDialog>, "open">) {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return setError("Enter a reason (at least 3 characters)");
    setBusy(true);
    const ok = await onSubmit(reason.trim());
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <DialogBody>
        <Field label={label} required error={error}>
          <Textarea autoFocus rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} aria-invalid={!!error} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant={tone === "danger" ? "destructive" : "default"} loading={busy}>{confirmLabel}</Button>
      </DialogFooter>
    </form>
  );
}
