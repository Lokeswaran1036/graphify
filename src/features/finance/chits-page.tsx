"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Gavel, HandCoins, Plus, Trash2, Wallet } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { memberName } from "@/lib/engine";
import {
  addSubscriber, auctionOf, chitsOf, collectInstalment, commissionEarned, conductAuction, createChit, grossInstalment, hasWon, monthDate, nextMonth, paidFor, payPrize, payable, removeSubscriber,
  MAX_DISCOUNT_PCT,
} from "@/lib/domain/chits";
import { submitForm } from "@/lib/domain/form-errors";
import { dshort, inr, num } from "@/lib/utils";
import type { Chit } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader, StatCard } from "@/components/ui/page";

const collected = (c: Chit) => c.collections.reduce((a, x) => a + x.amount, 0);

/* ------------------------------------------------------------------ list */
export function ChitsPage() {
  const db = useData();
  const rows = chitsOf(db);
  const [open, setOpen] = React.useState(false);
  const columns: Column<Chit>[] = [
    { id: "no", header: "Chit", accessor: (r) => r.no, cell: (r) => <Link href={`/chits/${r.id}`} className="font-medium text-primary hover:underline">{r.no}</Link> },
    { id: "n", header: "Name", accessor: (r) => r.name },
    { id: "v", header: "Chit value", align: "right", accessor: (r) => r.value, cell: (r) => inr(r.value) },
    { id: "i", header: "Monthly (gross)", align: "right", accessor: (r) => grossInstalment(r), cell: (r) => inr(grossInstalment(r)) },
    { id: "s", header: "Subscribers", align: "right", accessor: (r) => r.subscribers.length, cell: (r) => `${r.subscribers.length}/${r.size}` },
    { id: "a", header: "Auctions", align: "right", accessor: (r) => r.auctions.length, cell: (r) => `${r.auctions.length}/${r.size}` },
    { id: "st", header: "Start", accessor: (r) => r.startDate, cell: (r) => dshort(r.startDate), exportValue: (r) => dshort(r.startDate) },
    { id: "c", header: "Commission earned", align: "right", accessor: (r) => commissionEarned(r), cell: (r) => inr(commissionEarned(r)) },
    { id: "t", header: "Status", accessor: (r) => r.status, cell: (r) => <Badge tone={r.status === "Active" ? "success" : "neutral"}>{r.status}</Badge> },
  ];
  return (
    <>
      <PageHeader title="Chit funds" description="Monthly saving groups where one subscriber takes the pot each month through an auction." actions={<Button onClick={() => setOpen(true)}><Plus /> New chit</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Active chits" value={rows.filter((r) => r.status === "Active").length} />
        <StatCard label="Chit value running" value={inr(rows.filter((r) => r.status === "Active").reduce((a, r) => a + r.value, 0))} />
        <StatCard label="Collected" value={inr(rows.reduce((a, r) => a + collected(r), 0))} />
        <StatCard label="Commission earned" value={inr(rows.reduce((a, r) => a + commissionEarned(r), 0))} />
      </div>
      <Card><CardContent className="pt-4"><DataTable columns={columns} rows={rows} name="chit-funds" getRowId={(r) => r.id} /></CardContent></Card>
      {open && <NewChit onClose={() => setOpen(false)} />}
    </>
  );
}

function NewChit({ onClose }: { onClose: () => void }) {
  const db = useData();
  const [f, setF] = React.useState({ name: "", value: "100000", size: "20", commissionPct: "5", startDate: db.businessDate });
  const [, setE] = React.useState({});
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (createChit(d, { name: f.name, value: num(f.value), size: num(f.size), commissionPct: num(f.commissionPct), startDate: f.startDate }), true)), setE, "Chit created")) onClose();
  };
  const m = num(f.size) > 0 ? num(f.value) / num(f.size) : 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>New chit</DialogTitle><DialogDescription>The number of subscribers is also the number of months.</DialogDescription></DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Chit name" required className="sm:col-span-2"><Input value={f.name} onChange={set("name")} autoFocus maxLength={40} /></Field>
            <Field label="Chit value (₹)" required><Input inputMode="decimal" value={f.value} onChange={set("value")} /></Field>
            <Field label="Subscribers / months" required><Input inputMode="numeric" value={f.size} onChange={set("size")} /></Field>
            <Field label="Foreman commission (%)" required hint="Of the chit value, charged on each auction"><Input inputMode="decimal" value={f.commissionPct} onChange={set("commissionPct")} /></Field>
            <Field label="First month date" required><Input type="date" value={f.startDate} onChange={set("startDate")} /></Field>
            {m > 0 && <p className="text-sm text-muted-foreground sm:col-span-2">Each subscriber pays {inr(m)} a month before dividends.</p>}
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Create chit</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ detail */
export function ChitDetailPage() {
  const db = useData();
  const id = useParams<{ id: string }>().id;
  const c = chitsOf(db).find((x) => x.id === id);
  const [auction, setAuction] = React.useState(false);
  const [pay, setPay] = React.useState<{ memberId: string; month: number } | null>(null);
  const [prize, setPrize] = React.useState<number | null>(null);
  const [adding, setAdding] = React.useState("");
  if (!c) return <EmptyState title="Chit not found" description="It may have been removed." action={<Button asChild><Link href="/chits">Back to chits</Link></Button>} />;

  const months = Array.from({ length: c.size }, (_, i) => i + 1);
  const available = db.members.filter((m) => m.active && !c.subscribers.includes(m.id));
  const owed = c.subscribers.reduce((s, m) => s + c.auctions.reduce((t, a) => t + (paidFor(c, m, a.month) ? 0 : (payable(c, a.month) ?? 0)), 0), 0);

  const subCols: Column<string>[] = [
    { id: "n", header: "Subscriber", accessor: (m) => memberName(db, m) },
    { id: "w", header: "Pot taken", accessor: (m) => (hasWon(c, m) ? c.auctions.find((a) => a.winnerId === m)!.month : 0), cell: (m) => (hasWon(c, m) ? `Month ${c.auctions.find((a) => a.winnerId === m)!.month}` : "–") },
    { id: "p", header: "Paid", align: "right", accessor: (m) => c.collections.filter((x) => x.memberId === m).reduce((s, x) => s + x.amount, 0), cell: (m) => inr(c.collections.filter((x) => x.memberId === m).reduce((s, x) => s + x.amount, 0)) },
    { id: "o", header: "Due now", align: "right", accessor: (m) => c.auctions.reduce((t, a) => t + (paidFor(c, m, a.month) ? 0 : (payable(c, a.month) ?? 0)), 0), cell: (m) => { const v = c.auctions.reduce((t, a) => t + (paidFor(c, m, a.month) ? 0 : (payable(c, a.month) ?? 0)), 0); return v ? <span className="text-danger">{inr(v)}</span> : inr(0); } },
    { id: "x", header: "", noExport: true, sortable: false, align: "right", cell: (m) => (c.auctions.length ? null : <Button variant="ghost" size="icon-sm" aria-label={`Remove ${memberName(db, m)}`} onClick={() => run(() => useDB.getState().update((d) => removeSubscriber(d, c.id, m)), "Subscriber removed")}><Trash2 className="text-danger" /></Button>) },
  ];

  return (
    <>
      <PageHeader
        title={c.name}
        description={`${c.no} · ${inr(c.value)} over ${c.size} months · starts ${dshort(c.startDate)}`}
        meta={<Badge tone={c.status === "Active" ? "success" : "neutral"}>{c.status}</Badge>}
        actions={<Button onClick={() => setAuction(true)} disabled={c.status !== "Active" || nextMonth(c) > c.size}><Gavel /> Auction month {Math.min(nextMonth(c), c.size)}</Button>}
        backHref="/chits"
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Subscribers" value={`${c.subscribers.length}/${c.size}`} />
        <StatCard label="Collected" value={inr(collected(c))} />
        <StatCard label="Due from subscribers" value={inr(owed)} />
        <StatCard label="Commission earned" value={inr(commissionEarned(c))} />
      </div>

      {c.auctions.length === 0 && (
        <Card className="mb-4">
          <CardHeader title="Subscribers" description={`${c.subscribers.length} of ${c.size} places filled. Fill all places, then hold the first auction.`} />
          <CardContent className="flex flex-wrap items-end gap-3">
            <Field label="Add a member" className="w-72"><Select value={adding} onValueChange={setAdding} placeholder="Select member" options={available.map((m) => ({ value: m.id, label: `${m.name} · ${m.code}` }))} /></Field>
            <Button onClick={() => { if (run(() => useDB.getState().update((d) => (addSubscriber(d, c.id, adding), true)), "Subscriber added")) setAdding(""); }} disabled={!adding}><Plus /> Add</Button>
          </CardContent>
        </Card>
      )}

      <Card className="mb-4">
        <CardHeader title="Month by month" description="Click a due amount to collect it. The prize is paid after the winner has paid that month." />
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2 pr-3">Month</th><th className="pr-3">Date</th><th className="pr-3">Winner</th><th className="pr-3 text-right">Discount</th><th className="pr-3 text-right">Prize</th><th className="pr-3 text-right">Each pays</th><th className="pr-3 text-right">Paid</th><th />
              </tr>
            </thead>
            <tbody>
              {months.map((mo) => {
                const a = auctionOf(c, mo);
                const paidN = c.collections.filter((x) => x.month === mo).length;
                return (
                  <tr key={mo} className="border-t border-border">
                    <td className="py-2 pr-3 font-medium">{mo}</td>
                    <td className="pr-3">{dshort(monthDate(c, mo))}</td>
                    <td className="pr-3">{a ? memberName(db, a.winnerId) : <span className="text-muted-foreground">Not auctioned</span>}</td>
                    <td className="pr-3 text-right">{a ? inr(a.bid) : "–"}</td>
                    <td className="pr-3 text-right">{a ? inr(a.prize) : "–"}</td>
                    <td className="pr-3 text-right">{a ? inr(payable(c, mo) ?? 0) : "–"}</td>
                    <td className="pr-3 text-right">{a ? `${paidN}/${c.size}` : "–"}</td>
                    <td className="py-1 text-right">
                      {a && (a.prizePaid ? <Badge tone="success"><Check className="size-3" /> Prize paid</Badge> : <Button size="sm" variant="outline" disabled={!paidFor(c, a.winnerId, mo)} onClick={() => setPrize(mo)}><Wallet /> Pay prize {inr(a.prize)}</Button>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader title="Collections" description="Tick-grid of every subscriber and every auctioned month." />
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Subscriber</th>{c.auctions.map((a) => <th key={a.month} className="px-2 text-center">M{a.month}</th>)}</tr>
            </thead>
            <tbody>
              {c.subscribers.map((m) => (
                <tr key={m} className="border-t border-border">
                  <td className="py-1.5 pr-3 font-medium">{memberName(db, m)}</td>
                  {c.auctions.map((a) => (
                    <td key={a.month} className="px-2 text-center">
                      {paidFor(c, m, a.month) ? <Check className="mx-auto size-4 text-success" aria-label="Paid" /> : <Button size="sm" variant="outline" onClick={() => setPay({ memberId: m, month: a.month })}><HandCoins /> {inr(payable(c, a.month) ?? 0)}</Button>}
                    </td>
                  ))}
                </tr>
              ))}
              {!c.subscribers.length && <tr><td className="py-4 text-muted-foreground">No subscribers yet.</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card><CardHeader title="Subscribers" /><CardContent><DataTable columns={subCols} rows={c.subscribers} name={`${c.no}-subscribers`} getRowId={(m) => m} /></CardContent></Card>

      {auction && <AuctionDialog c={c} onClose={() => setAuction(false)} />}
      {pay && <AccountDialog title={`Collect ${inr(payable(c, pay.month) ?? 0)} from ${memberName(db, pay.memberId)}`} label="Money goes into" action="Collect" onClose={() => setPay(null)} onConfirm={(acc) => run(() => useDB.getState().update((d) => (collectInstalment(d, c.id, pay.memberId, pay.month, acc), true)), "Instalment collected")} />}
      {prize !== null && <AccountDialog title={`Pay prize of ${inr(auctionOf(c, prize)?.prize ?? 0)} to ${memberName(db, auctionOf(c, prize)?.winnerId ?? "")}`} label="Pay from" action="Pay prize" onClose={() => setPrize(null)} onConfirm={(acc) => run(() => useDB.getState().update((d) => (payPrize(d, c.id, prize, acc), true)), "Prize paid")} />}
    </>
  );
}

function AuctionDialog({ c, onClose }: { c: Chit; onClose: () => void }) {
  const db = useData();
  const month = nextMonth(c);
  const last = month === c.size;
  const eligible = c.subscribers.filter((m) => !hasWon(c, m));
  const [f, setF] = React.useState({ winnerId: last ? (eligible[0] ?? "") : "", bid: "", date: db.businessDate });
  const [, setE] = React.useState({});
  const bid = last ? 0 : num(f.bid);
  const commission = (c.value * c.commissionPct) / 100;
  const dividend = bid > 0 ? Math.max(0, (bid - commission) / c.size) : 0;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitForm(() => useDB.getState().update((d) => (conductAuction(d, c.id, { winnerId: f.winnerId, bid, date: f.date }), true)), setE, `Month ${month} auctioned`)) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>Auction for month {month}</DialogTitle><DialogDescription>{last ? "The last month goes to the one subscriber left, with no discount." : `The winner accepts a discount off ${inr(c.value)} (at most ${MAX_DISCOUNT_PCT}%).`}</DialogDescription></DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Winner" required className="sm:col-span-2"><Select value={f.winnerId} onValueChange={(v) => setF((p) => ({ ...p, winnerId: v }))} placeholder="Select winner" options={eligible.map((m) => ({ value: m, label: memberName(db, m) }))} /></Field>
            {!last && <Field label="Discount accepted (₹)" required hint={`At least the commission ${inr(commission)}`}><Input inputMode="decimal" value={f.bid} onChange={(e) => setF((p) => ({ ...p, bid: e.target.value }))} /></Field>}
            <Field label="Auction date" required><Input type="date" value={f.date} max={db.businessDate} onChange={(e) => setF((p) => ({ ...p, date: e.target.value }))} /></Field>
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm sm:col-span-2">
              <p>Prize to the winner: <b>{inr(c.value - bid)}</b></p>
              <p>Dividend to each subscriber: <b>{inr(dividend)}</b> · each pays <b>{inr(Math.max(0, grossInstalment(c) - dividend))}</b></p>
            </div>
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Record auction</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AccountDialog({ title, label, action, onClose, onConfirm }: { title: string; label: string; action: string; onClose: () => void; onConfirm: (accountId: string) => unknown }) {
  const db = useData();
  const accounts = db.accounts.filter((a) => a.active);
  const [accountId, setAccountId] = React.useState(accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? "");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onConfirm(accountId)) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
          <DialogBody><Field label={label} required><Select value={accountId} onValueChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name }))} /></Field></DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">{action}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
