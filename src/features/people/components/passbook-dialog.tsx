"use client";

import * as React from "react";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import { dshort, inr2, num } from "@/lib/utils";
import type { Group, Member } from "@/lib/types";
import { savBal, type SavingsEntry } from "@/lib/domain/savings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { postSavings } from "../lib/groups";

export function PassbookDialog({ group, member, onClose }: { group: Group; member: Member | null; onClose: () => void }) {
  return (
    <Dialog open={!!member} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">{member && <Passbook group={group} member={member} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function Passbook({ group, member, onClose }: { group: Group; member: Member; onClose: () => void }) {
  const db = useData();
  const accounts = db.accounts.filter((a) => a.active);
  const [type, setType] = React.useState("Deposit");
  const [amount, setAmount] = React.useState("");
  const [accountId, setAccountId] = React.useState(accounts.find((a) => a.kind === "Cash")?.id ?? "");
  const [note, setNote] = React.useState("");

  const entries = ((db.savings ?? []) as SavingsEntry[]).filter((s) => s.memberId === member.id && s.groupId === group.id).sort((a, b) => a.date.localeCompare(b.date));
  const signed = (s: SavingsEntry) => (s.type === "Deposit" ? s.amount : -s.amount);
  const lines = entries.map((s, i) => ({ ...s, balance: entries.slice(0, i + 1).reduce((a, x) => a + signed(x), 0) }));

  const post = () => {
    const ok = run(() => useDB.getState().update((d) => {
      postSavings(d, group.id, member.id, { type, amount: num(amount), accountId, note });
      return true;
    }), "Entry posted");
    if (ok) {
      setAmount("");
      setNote("");
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Passbook — {member.name}</DialogTitle>
        <DialogDescription>
          {group.name} · Balance <b className="tabular text-foreground">{inr2(savBal(db, member.id, group.id))}</b>
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-5">
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="tabular w-full text-sm">
            <thead>
              <tr className="bg-muted/60 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-semibold">Date</th>
                <th className="px-3 py-2 font-semibold">Type</th>
                <th className="px-3 py-2 text-right font-semibold">Amount</th>
                <th className="px-3 py-2 text-right font-semibold">Balance</th>
                <th className="px-3 py-2 font-semibold">Note</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((s) => (
                <tr key={s.id} className="border-t border-border/60">
                  <td className="px-3 py-2">{dshort(s.date)}</td>
                  <td className="px-3 py-2">{s.type}</td>
                  <td className="px-3 py-2 text-right">{inr2(s.amount)}</td>
                  <td className="px-3 py-2 text-right">{inr2(s.balance)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{s.note}</td>
                </tr>
              ))}
              {lines.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">No entries yet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Entry type">
            <Select aria-label="Entry type" value={type} onValueChange={setType} options={["Deposit", "Withdrawal"].map((x) => ({ value: x, label: x }))} />
          </Field>
          <Field label="Amount">
            <Input aria-label="Amount" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
          </Field>
          <Field label="Account">
            <Select aria-label="Account" value={accountId} onValueChange={setAccountId} placeholder="Select" options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
          <Field label="Note">
            <Input aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          </Field>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button onClick={post}>Post entry</Button>
      </DialogFooter>
    </>
  );
}
