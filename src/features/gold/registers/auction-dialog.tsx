"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { DB } from "@/lib/types";
import { Alert } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { KV } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { run } from "@/lib/actions";
import { useDB } from "@/lib/store";
import { inr, num } from "@/lib/utils";
import { MODES, accountsFor, auctionLoan, dues, lastTxDate, loanById, valueNow } from "../lib/engine";
import type { GoldLoan } from "../lib/types";
import { toast } from "sonner";

/** Records the auction of an overdue gold loan: sale proceeds, recovery split, surplus refund and write-off. */
export function AuctionDialog({ db, loan, onClose }: { db: DB; loan: GoldLoan | null; onClose: () => void }) {
  return (
    <Dialog open={!!loan} onOpenChange={(o) => !o && onClose()}>
      {loan && <AuctionForm db={db} loan={loan} onClose={onClose} />}
    </Dialog>
  );
}

function AuctionForm({ db, loan, onClose }: { db: DB; loan: GoldLoan; onClose: () => void }) {
  const router = useRouter();
  const [date, setDate] = React.useState(db.businessDate);
  const [buyer, setBuyer] = React.useState("");
  const [sale, setSale] = React.useState(() => String(valueNow(db, loan)));
  const [mode, setMode] = React.useState("Cash");
  const [accountId, setAccountId] = React.useState("");
  const [refund, setRefund] = React.useState(true);
  const dd = dues(db, loan, date || db.businessDate);
  const diff = num(sale) - dd.total;

  const record = () => {
    const au = run(() => useDB.getState().update((d) => {
      const l = loanById(d, loan.id);
      if (!l) throw new Error("Loan not found");
      return auctionLoan(d, l, { date, buyer, sale: num(sale), mode, accountId, refund });
    }));
    if (!au) return;
    toast.success(`Auction ${au.no} recorded for ${loan.no}`);
    onClose();
    router.push(`/gold/loans/${loan.id}`);
  };

  return (
    <DialogContent size="md">
      <DialogHeader>
        <DialogTitle>Auction gold — {loan.no}</DialogTitle>
        <DialogDescription>Sale proceeds clear penalty, then interest, then principal. Any shortfall is written off.</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <div className="rounded-xl bg-primary-soft px-4 py-2">
          <KV label="Principal">{inr(dd.P)}</KV>
          <KV label="Interest due">{inr(dd.I)}</KV>
          <KV label="Penalty due">{inr(dd.pen)}</KV>
          <KV label="Gold market value now">{inr(valueNow(db, loan))}</KV>
          <KV className="mt-1 border-t border-border/60 pt-2 text-base" label="Total dues">{inr(dd.total)}</KV>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Auction date" required><Input type="date" value={date} min={lastTxDate(db, loan)} max={db.businessDate} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Buyer name" required><Input value={buyer} onChange={(e) => setBuyer(e.target.value)} /></Field>
          <Field label="Sale amount (₹)" required><Input type="number" min={1} step={1} value={sale} onChange={(e) => setSale(e.target.value)} /></Field>
          <Field label="Mode" required><Select value={mode} onValueChange={(v) => { setMode(v); setAccountId(""); }} options={MODES.map((m) => ({ value: m, label: m }))} /></Field>
          <Field label="Cash / bank account" required><Select value={accountId} onValueChange={setAccountId} placeholder="Select account" options={accountsFor(db, mode).map((a) => ({ value: a.id, label: a.name }))} /></Field>
          <CheckboxField className="self-end pb-2" label="Refund surplus to customer" checked={refund} onCheckedChange={(c) => setRefund(c === true)} />
        </div>
        <Alert tone={diff >= 0 ? "success" : "warning"}>
          {diff >= 0 ? <>Surplus <b>{inr(diff)}</b> {refund ? "refunded to customer" : "held"}</> : <>Shortfall <b>{inr(-diff)}</b> written off</>}
        </Alert>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button variant="destructive" onClick={record}>Record auction</Button>
      </DialogFooter>
    </DialogContent>
  );
}
