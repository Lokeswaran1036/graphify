"use client";

import * as React from "react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import { instDone } from "@/lib/engine";
import { amendLoan, rescheduleLoan } from "@/lib/domain/loan-ops";
import { PURPOSES, rejectRequest, type LoanRequest } from "@/lib/domain/loan-requests";
import { inr2 } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ledgerCheck } from "../lib/ledger-check";
import { staffOptions } from "../lib/options";

/* Each dialog keeps its form state in a child that only exists while the dialog is open, so it starts fresh every time. */

/** Reject a pending request; a reason is mandatory. */
export function RejectDialog({ request, onClose }: { request: LoanRequest | null; onClose: () => void }) {
  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{request && <RejectForm request={request} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function RejectForm({ request, onClose }: { request: LoanRequest; onClose: () => void }) {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  const submit = () => {
    if (!reason.trim()) return setError("Enter a reason for rejection");
    const ok = run(() => useDB.getState().update((d) => rejectRequest(d, request.id, reason).id));
    if (ok) {
      toast.warning(`Loan ${request.no} rejected`);
      onClose();
    }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Reject loan {request.no}</DialogTitle>
        <DialogDescription>The reason is kept on the request.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field label="Reason for rejection" required error={error}>
          <Textarea autoFocus rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setError(""); }} aria-invalid={!!error} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button variant="destructive" onClick={submit}>Reject request</Button>
      </DialogFooter>
    </>
  );
}

/** Reschedule (shift every unpaid EMI) or change the next EMI date. */
export function EmiDateDialog({ loan, kind, onClose }: { loan: LoanRequest; kind: "shift" | "change" | null; onClose: () => void }) {
  return (
    <Dialog open={!!kind} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{kind && <EmiDateForm loan={loan} kind={kind} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EmiDateForm({ loan, kind, onClose }: { loan: LoanRequest; kind: "shift" | "change"; onClose: () => void }) {
  const [date, setDate] = React.useState(loan.schedule.find((s) => !instDone(s))?.due ?? "");
  const submit = () => {
    const res = run(() => useDB.getState().update((d) => rescheduleLoan(d, loan.id, date, kind)));
    if (!res) return;
    if (res.moved) toast.success(kind === "shift" ? `Rescheduled by ${res.delta} days` : "EMI date changed");
    onClose();
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{kind === "shift" ? "Reschedule unpaid EMIs" : "Change EMI date"}</DialogTitle>
        <DialogDescription>
          {kind === "shift" ? "Remaining EMI dates shift by the same number of days. Amounts do not change." : "The next EMI moves to this date and later EMIs follow at the loan frequency."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field label={kind === "shift" ? "New due date for the first unpaid EMI" : "New date for the next EMI"} required>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={submit}>Save</Button>
      </DialogFooter>
    </>
  );
}

/** Amend the non-financial details of a disbursed loan. */
export function AmendDialog({ loan, open, onClose }: { loan: LoanRequest; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>{open && <AmendForm loan={loan} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function AmendForm({ loan, onClose }: { loan: LoanRequest; onClose: () => void }) {
  const db = useData();
  const [v, setV] = React.useState({ purpose: loan.purpose, agentId: loan.agentId, remarks: loan.remarks ?? "" });
  const submit = () => {
    const done = run(() => { useDB.getState().update((d) => amendLoan(d, loan.id, v)); return true; }, "Loan amended");
    if (done) onClose();
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Amend loan · {loan.no}</DialogTitle>
        <DialogDescription>Amounts, rate and schedule cannot be amended on a disbursed loan: use Reschedule or Change EMI date.</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Purpose"><Select value={v.purpose} onValueChange={(purpose) => setV({ ...v, purpose })} options={PURPOSES.map((p) => ({ value: p, label: p }))} /></Field>
          <Field label="Field agent"><Select value={v.agentId} onValueChange={(agentId) => setV({ ...v, agentId })} placeholder="None" options={staffOptions(db)} /></Field>
        </div>
        <Field label="Remarks"><Textarea rows={2} value={v.remarks} onChange={(e) => setV({ ...v, remarks: e.target.value })} /></Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={submit}>Save</Button>
      </DialogFooter>
    </>
  );
}

/** Reconciliation of the loan record with its receipts and cash-book postings. */
export function LedgerCheckDialog({ loan, open, onClose }: { loan: LoanRequest; open: boolean; onClose: () => void }) {
  const db = useData();
  const rows = open ? ledgerCheck(db, loan) : [];
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Ledger check · {loan.no}</DialogTitle>
          <DialogDescription>Compares the loan record with its receipts and cash-book postings.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="tabular w-full text-[13px]">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Check</th>
                  <th className="px-3 py-2 text-right font-semibold">Loan record</th>
                  <th className="px-3 py-2 text-right font-semibold">Ledger</th>
                  <th className="px-3 py-2"><span className="sr-only">Result</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className="border-t border-border/70">
                    <td className="px-3 py-2">{r.label}</td>
                    <td className="px-3 py-2 text-right">{inr2(r.loan)}</td>
                    <td className="px-3 py-2 text-right">{inr2(r.ledger)}</td>
                    <td className="px-3 py-2 text-right"><Badge tone={r.ok ? "success" : "danger"}>{r.ok ? "OK" : "Mismatch"}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogBody>
        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
