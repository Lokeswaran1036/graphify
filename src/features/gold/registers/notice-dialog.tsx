"use client";

import * as React from "react";
import { toast } from "sonner";
import type { DB } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { KV } from "@/components/ui/card";
import { useDB } from "@/lib/store";
import { inr, uid } from "@/lib/utils";
import { dues, gold, goldSeq } from "../lib/engine";
import type { GoldLoan, GoldNotice } from "../lib/types";
import { printNotice } from "./print";

export const NOTICE_TYPES = ["1st Reminder", "2nd Notice", "Final Notice (Auction)"];

/** Generates (and prints) an overdue notice for a gold loan. */
export function NoticeDialog({ db, loan, onClose }: { db: DB; loan: GoldLoan | null; onClose: () => void }) {
  return (
    <Dialog open={!!loan} onOpenChange={(o) => !o && onClose()}>
      {loan && <NoticeForm db={db} loan={loan} onClose={onClose} />}
    </Dialog>
  );
}

function NoticeForm({ db, loan, onClose }: { db: DB; loan: GoldLoan; onClose: () => void }) {
  const d = dues(db, loan);
  const [type, setType] = React.useState(NOTICE_TYPES[d.odDays > 60 ? 2 : d.odDays > 30 ? 1 : 0]);
  const [date, setDate] = React.useState(db.businessDate);

  const generate = () => {
    const when = date || db.businessDate;
    if (when > db.businessDate) return void toast.error("Notice date cannot be in the future");
    const dd = dues(db, loan);
    const n = useDB.getState().update((x): GoldNotice => {
      const note: GoldNotice = { id: uid(), no: goldSeq(x, "notice", 4, `NTC-${x.businessDate.slice(0, 4)}-`), loanId: loan.id, date: when, type, amount: dd.total, odDays: dd.odDays };
      gold(x).notices.push(note);
      return note;
    });
    onClose();
    printNotice(db, n);
    toast.success(`Notice ${n.no} generated`);
  };

  return (
    <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Generate notice — {loan.no}</DialogTitle>
          <DialogDescription>The notice is saved to the register and opened for printing.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {(
            <div className="rounded-xl bg-primary-soft px-4 py-2">
              <KV label="Overdue days">{d.odDays > 0 ? d.odDays : "Not overdue"}</KV>
              <KV label="Principal">{inr(d.P)}</KV>
              <KV label="Interest due">{inr(d.I)}</KV>
              <KV label="Penalty">{inr(d.pen)}</KV>
              <KV className="mt-1 border-t border-border/60 pt-2 text-base" label="Total due">{inr(d.total)}</KV>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Notice type"><Select value={type} onValueChange={setType} options={NOTICE_TYPES.map((t) => ({ value: t, label: t }))} /></Field>
            <Field label="Notice date"><Input type="date" value={date} max={db.businessDate} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={generate}>Generate &amp; print</Button>
        </DialogFooter>
    </DialogContent>
  );
}
