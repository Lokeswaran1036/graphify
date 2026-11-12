"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { printDocument } from "@/lib/print";
import { addPeriod } from "@/lib/engine";
import { useDB } from "@/lib/store";
import type { DB } from "@/lib/types";
import { dshow, inr, num } from "@/lib/utils";
import { releaseNoteHtml } from "../lib/docs";
import { addLoanItem, defaultAccount, dues, itemsWeight, itemTypes, loanById, outP, PURITIES, purRate, releaseCalc, releaseItems, renewLoan, valueNow } from "../lib/engine";
import type { GoldLoan } from "../lib/types";
import { AccountPick, Panel, PRow } from "./shared";

interface P { db: DB; loan: GoldLoan; onClose: () => void }

function Shell({ title, description, onClose, onOk, okLabel, children, size = "md" }: { title: string; description?: string; onClose: () => void; onOk: () => void; okLabel: string; children: React.ReactNode; size?: "sm" | "md" | "lg" }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size={size}>
        <DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader>
        <DialogBody className="space-y-4">{children}</DialogBody>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={onOk}>{okLabel}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const attempt = (fn: () => void, ok: string, done: () => void) => {
  try {
    fn();
    toast.success(ok);
    done();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Something went wrong");
  }
};

export function RenewDialog({ db, loan, onClose }: P) {
  const d = dues(db, loan);
  const due0 = d.I + d.pen;
  const [newDue, setNewDue] = React.useState(addPeriod(loan.due > db.businessDate ? loan.due : db.businessDate, "Monthly", 6));
  const [mode, setMode] = React.useState("Cash");
  const [acc, setAcc] = React.useState(defaultAccount(db, "Cash", loan.branchId));
  return (
    <Shell title={`Renew loan ${loan.no}`} description="Interest and penalty due are collected today; principal carries forward to the new due date." onClose={onClose} okLabel="Renew loan"
      onOk={() => attempt(() => useDB.getState().update((x) => renewLoan(x, loanById(x, loan.id)!, { newDue, mode, accountId: acc })), `${loan.no} renewed — new due date ${dshow(newDue)}`, onClose)}>
      <Panel>
        <PRow label="Interest due" tone="warning">{inr(d.I)}</PRow>
        <PRow label="Penalty due" tone="danger">{inr(d.pen)}</PRow>
        <PRow label="Payable to renew" strong>{inr(due0)}</PRow>
        <PRow label="Current due date">{dshow(loan.due)}</PRow>
        <PRow label="Principal carried forward">{inr(d.P)}</PRow>
      </Panel>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New due date" required><Input type="date" value={newDue} onChange={(e) => setNewDue(e.target.value)} /></Field>
        <div className="hidden sm:block" />
        <AccountPick db={db} mode={mode} accountId={acc} branchId={loan.branchId} required={due0 > 0} onChange={(m, a) => { setMode(m); setAcc(a); }} />
      </div>
    </Shell>
  );
}

export function ReleaseDialog({ db, loan, onClose }: P) {
  const [sel, setSel] = React.useState<number[]>([]);
  const [pp, setPp] = React.useState("0");
  const [pi, setPi] = React.useState("0");
  const [mode, setMode] = React.useState("Cash");
  const [acc, setAcc] = React.useState(defaultAccount(db, "Cash", loan.branchId));
  const c = releaseCalc(db, loan, sel);
  return (
    <Shell size="lg" title={`Part release — ${loan.no}`} description={`Select items to hand back. Outstanding after the principal paid must stay within ${c.ltv}% of the remaining gold's value.`} onClose={onClose} okLabel="Release items"
      onOk={() =>
        attempt(() => {
          const rel = useDB.getState().update((x) => releaseItems(x, loanById(x, loan.id)!, { released: sel, principal: num(pp), interest: num(pi), mode, accountId: acc }));
          const nd = useDB.getState().db!;
          printDocument(nd, `Gold Release Note — ${loan.no}`, releaseNoteHtml(nd, loanById(nd, loan.id)!, rel, num(pp), outP(loanById(nd, loan.id)!)));
        }, "Items released", onClose)}>
      <div className="divide-y divide-border rounded-lg border border-border">
        {loan.items.map((i, k) => (
          <label key={k} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
            <Checkbox checked={sel.includes(k)} onCheckedChange={(v) => setSel(v === true ? [...sel, k] : sel.filter((x) => x !== k))} aria-label={`Release ${i.type}`} />
            <span className="flex-1">{i.type} · {i.purity}ct</span>
            <span className="tabular text-muted-foreground">{i.net.toFixed(3)} g · {inr(i.net * purRate(db, i.purity))}</span>
          </label>
        ))}
      </div>
      <Panel>
        <PRow label="Remaining gold value (today)">{inr(c.rv)}</PRow>
        <PRow label={`Max outstanding @${c.ltv}% LTV`}>{inr(c.allowed)}</PRow>
        <PRow label="Outstanding principal now">{inr(c.d.P)}</PRow>
        <PRow label="Minimum principal to pay" strong>{inr(c.minPay)}</PRow>
      </Panel>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Principal paid (₹)"><Input type="number" min="0" step="1" value={pp} onChange={(e) => setPp(e.target.value)} /></Field>
        <Field label="Interest paid (₹)" hint={`Interest due ${inr(c.d.I)}`}><Input type="number" min="0" step="1" value={pi} onChange={(e) => setPi(e.target.value)} /></Field>
        <AccountPick db={db} mode={mode} accountId={acc} branchId={loan.branchId} required={num(pp) + num(pi) > 0} onChange={(m, a) => { setMode(m); setAcc(a); }} />
      </div>
    </Shell>
  );
}

export function AddItemDialog({ db, loan, onClose }: P) {
  const types = itemTypes(db);
  const [f, setF] = React.useState({ type: types[0]?.name ?? "", purity: "22", gross: "", stone: "0", pieces: "1", desc: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell title={`Add gold item to ${loan.no}`} description="Adds collateral; the pledged gold value is increased at today's rate. The loan amount does not change." onClose={onClose} okLabel="Add item"
      onOk={() => attempt(() => useDB.getState().update((x) => addLoanItem(x, loanById(x, loan.id)!, { type: f.type, purity: f.purity, gross: num(f.gross), stone: num(f.stone), pieces: num(f.pieces), desc: f.desc })), "Item added", onClose)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Item type" required><Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })} options={types.map((t) => ({ value: t.name, label: t.name }))} /></Field>
        <Field label="Purity" required><Select value={f.purity} onValueChange={(v) => setF({ ...f, purity: v })} options={PURITIES.map((p) => ({ value: p, label: `${p} Carat` }))} /></Field>
        <Field label="Gross weight (g)" required><Input type="number" step="0.001" min="0" value={f.gross} onChange={set("gross")} /></Field>
        <Field label="Stone weight (g)"><Input type="number" step="0.001" min="0" value={f.stone} onChange={set("stone")} /></Field>
        <Field label="Pieces"><Input type="number" min="1" value={f.pieces} onChange={set("pieces")} /></Field>
        <Field label="Description"><Input value={f.desc} onChange={set("desc")} /></Field>
      </div>
      <p className="text-xs text-muted-foreground">Current weight {itemsWeight(loan.items).toFixed(3)} g · gold value now {inr(valueNow(db, loan))}</p>
    </Shell>
  );
}
