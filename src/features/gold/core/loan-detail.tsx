"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BookOpen, ChevronDown, FileText, Gavel, Plus, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { printDocument } from "@/lib/print";
import { branchName, memberOf, staffName } from "@/lib/engine";
import { dshort, dshow, inr, inr2, num } from "@/lib/utils";
import { agreementHtml, buybackHtml, pledgeHtml, printReceipt, printTicket } from "../lib/docs";
import { activeBatchOf, curLtv, dues, gold, itemRate, itemsWeight, loanById, memAddr, outP, schemeOf, valueNow } from "../lib/engine";
import { useGoldDB } from "../lib/use-gold";
import { NoticeDialog } from "../registers/notice-dialog";
import { AuctionDialog } from "../registers/auction-dialog";
import { AddItemDialog, ReleaseDialog, RenewDialog } from "./loan-dialogs";
import { GoldLoading, LoanStatusBadge, NotFound, Panel, PRow } from "./shared";

type Dlg = "renew" | "release" | "item" | "notice" | "auction" | null;

export function LoanDetailPage() {
  const db = useGoldDB();
  const { id } = useParams<{ id: string }>();
  const [dlg, setDlg] = React.useState<Dlg>(null);
  const [asOf, setAsOf] = React.useState("");
  if (!db) return <GoldLoading />;
  const l = loanById(db, id);
  if (!l) return <NotFound what="Gold loan" href="/gold/loans" label="Back to loan book" />;

  const m = memberOf(db, l.memberId);
  const sc = schemeOf(db, l);
  const act = l.status === "Active";
  const d = dues(db, l);
  const bt = activeBatchOf(db, l);
  const asDate = asOf && asOf >= l.date ? asOf : db.businessDate;
  const da = dues(db, l, asDate);
  const pays = gold(db).payments.filter((p) => p.loanId === l.id).sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
  const live = pays.filter((p) => !p.reversed);
  const sum = (k: "principal" | "interest" | "penalty" | "total") => live.reduce((a, p) => a + p[k], 0);
  const doc = (title: string, html: string) => printDocument(db, `${title} — ${l.no}`, html);
  const close = () => setDlg(null);

  return (
    <>
      <PageHeader
        title={l.no}
        backHref="/gold/loans"
        description={`Created ${dshow(l.date)} · Due ${dshow(l.due)}`}
        meta={<LoanStatusBadge loan={l} repledged={!!bt} />}
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline"><FileText /> Documents <ChevronDown /></Button></DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => doc("Gold Pledge Receipt", pledgeHtml(db, l))}>Pledge receipt</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => doc("Loan Agreement", agreementHtml(db, l))}>Loan agreement</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => doc("Buyback Agreement", buybackHtml(db, l))}>Buyback agreement (EN / தமிழ்)</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => printTicket(db, l)}>Loan ticket</DropdownMenuItem>
                {act && <DropdownMenuItem onSelect={() => setDlg("notice")}>Overdue notice…</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button asChild variant="outline"><Link href={`/gold/loans/${l.id}/ledger`}><BookOpen /> Ledger</Link></Button>
            {act && <Button asChild><Link href={`/gold/loans/${l.id}/pay`}>Collect payment</Link></Button>}
          </>
        }
      />
      {act && (
        <div className="actions-row mb-6 flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline"><Link href={`/gold/loans/${l.id}/topup`}>Top-up</Link></Button>
          {!bt && <Button asChild size="sm" variant="outline"><Link href={`/gold/batches/new?loan=${l.id}`}>Repledge</Link></Button>}
          <Button size="sm" variant="outline" onClick={() => setDlg("renew")}>Renew</Button>
          <Button size="sm" variant="outline" onClick={() => setDlg("release")}>Part release</Button>
          <Button size="sm" variant="outline" onClick={() => setDlg("item")}><Plus /> Add item</Button>
          <Button asChild size="sm" variant="outline"><Link href={`/gold/foreclosure/${l.memberId}`}>Foreclose</Link></Button>
          {d.odNow && <Button size="sm" variant="destructive" onClick={() => setDlg("auction")}><Gavel /> Auction</Button>}
        </div>
      )}
      <Grid cols={4} className="mb-4">
        <StatCard label="Principal outstanding" value={inr(d.P)} />
        <StatCard label="Interest due" value={inr(d.I)} sub={`${d.age} days accrued`} />
        <StatCard label="Current LTV" value={`${curLtv(db, l).toFixed(1)}%`} sub={`Gold now ${inr(valueNow(db, l))}`} />
        <StatCard label={d.odDays > 0 && act ? "Overdue days" : "Days to due"} tone={d.odDays > 0 && act ? "danger" : "default"} value={act ? Math.abs(d.odDays) : "—"} sub={act ? (d.odDays > 0 ? "overdue" : "until due") : undefined} />
      </Grid>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader eyebrow="Customer" title="Member details" />
            <CardContent className="grid gap-x-8 sm:grid-cols-2">
              <KV label="Name"><Link href={`/gold/member/${l.memberId}`} className="text-primary hover:underline">{m?.name ?? "—"}</Link></KV>
              <KV label="Mobile">{m?.mobile}</KV>
              <KV label="Aadhaar">{m?.aadhaar || "—"}</KV>
              <KV label="KYC"><Badge tone={m?.kyc === "Verified" ? "success" : "warning"}>{m?.kyc || "Pending"}</Badge></KV>
              <KV label="Address">{m ? memAddr(m) || "—" : "—"}</KV>
              <KV label="Handled by">{staffName(db, l.staffId)}</KV>
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Collateral" title={`Gold items (${l.items.length})`} description={`Total ${itemsWeight(l.items).toFixed(3)} g`} />
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead><tr className="eyebrow text-left"><th className="pb-2">#</th><th>Item</th><th>Purity</th><th className="text-right">Gross</th><th className="text-right">Stone</th><th className="text-right">Net</th><th className="text-right">Rate/g</th><th className="text-right">Value</th><th>Photo</th></tr></thead>
                <tbody className="tabular">
                  {l.items.map((i, k) => (
                    <tr key={k} className="border-t border-border">
                      <td className="py-2">{k + 1}</td><td>{i.type}</td><td><Badge tone="primary">{i.purity} Carat</Badge></td>
                      <td className="text-right">{i.gross.toFixed(3)}g</td><td className="text-right">{i.stone.toFixed(3)}g</td><td className="text-right font-medium">{i.net.toFixed(3)}g</td>
                      <td className="text-right">{inr(itemRate(db, l, i))}</td><td className="text-right">{inr(i.net * itemRate(db, l, i))}</td>
                      <td>{i.photo ? <img src={i.photo} alt={`${i.type} photo`} className="size-10 rounded-md border border-border object-cover" /> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Receipts" title="Payment history" />
            <CardContent className="overflow-x-auto">
              {pays.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No payments yet.</p> : (
                <table className="w-full min-w-[620px] text-sm">
                  <thead><tr className="eyebrow text-left"><th className="pb-2">Receipt</th><th>Date</th><th>Type</th><th>Mode</th><th className="text-right">Principal</th><th className="text-right">Interest</th><th className="text-right">Penalty</th><th className="text-right">Total</th></tr></thead>
                  <tbody className="tabular">
                    {pays.map((p) => (
                      <tr key={p.id} className={`border-t border-border ${p.reversed ? "text-muted-foreground line-through" : ""}`}>
                        <td className="py-2"><button type="button" className="text-primary hover:underline" onClick={() => printReceipt(db, p)}><Printer className="mr-1 inline size-3" />{p.no}</button></td>
                        <td>{dshort(p.date)}</td><td><Badge tone="info">{p.type}</Badge>{p.reversed && <Badge className="ml-1" tone="danger">Reversed</Badge>}</td><td>{p.mode}</td>
                        <td className="text-right">{inr(p.principal)}</td><td className="text-right">{inr(p.interest)}</td><td className="text-right">{inr(p.penalty)}</td><td className="text-right font-medium">{inr(p.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="tabular font-medium"><tr className="border-t border-border"><td colSpan={4} className="py-2">Totals</td><td className="text-right">{inr(sum("principal"))}</td><td className="text-right">{inr(sum("interest"))}</td><td className="text-right">{inr(sum("penalty"))}</td><td className="text-right">{inr(sum("total"))}</td></tr></tfoot>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Terms" title="Loan terms" />
            <CardContent>
              <KV label="Loan amount">{inr(l.amount)}</KV>
              {l.topups.length > 0 && <KV label="Top-ups">{inr(l.topups.reduce((a, t) => a + t.amount, 0))}</KV>}
              <KV label="Gold value">{inr(l.goldValue)}</KV>
              <KV label="Gold rate applied">{inr2(l.pledgeRate)}/g</KV>
              <KV label="LTV applied">{num(l.ltv).toFixed(2)}%</KV>
              <KV label="Interest rate">{num(l.rate).toFixed(2)}% {l.emi ? "EMI" : "flat monthly"}</KV>
              <KV label="Penalty rate">{num(l.penaltyRate).toFixed(2)}% p.a.</KV>
              <KV label="Processing fee">{inr(l.pf)}</KV>
              {l.emi && <KV label="EMI">{inr(l.emi.amt)} × {l.emi.n}</KV>}
              {l.packet && <KV label="Packet no">{l.packet}</KV>}
              {!!l.renewals?.length && <KV label="Renewals">{l.renewals.length} (last {dshort(l.renewals[l.renewals.length - 1].date)})</KV>}
              {!!l.releases?.length && <KV label="Items released">{l.releases.reduce((a, r) => a + r.items.length, 0)}</KV>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Dues" title="Amount due" description={`As of ${dshow(asDate)}`} />
            <CardContent className="space-y-3">
              <Panel>
                <PRow label="Principal outstanding" tone="info">{inr(da.P)}</PRow>
                <PRow label={l.emi ? "Interest (EMI due)" : `Interest (${da.age} days)`} tone="warning">{inr(da.I)}</PRow>
                <PRow label="Penalty due" tone="danger">{inr(da.pen)}</PRow>
                <PRow label="Total due" strong>{inr(da.total)}</PRow>
              </Panel>
              <Field label="Recalculate as of"><Input type="date" min={l.date} value={asOf || db.businessDate} onChange={(e) => setAsOf(e.target.value)} aria-label="Recalculate as of" /></Field>
              {asOf && asOf < l.date && <p role="alert" className="text-xs text-danger">Date cannot be before the loan date</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Setup" title="Scheme and branch" />
            <CardContent>
              <KV label="Scheme">{sc?.name ?? "—"}</KV>
              {sc && <KV label="Method">{`${sc.calc.startsWith("Flat") ? "Flat" : "Reducing"} / ${sc.dayCount.startsWith("Strict") ? "Strict" : "Act/365"}`}</KV>}
              <KV label="Interest type">{sc?.slabOn ? <Badge tone="info">Slab-based</Badge> : "Fixed"}</KV>
              <KV label="Branch">{branchName(db, l.branchId)}</KV>
              <KV label="Payment mode">{l.mode}</KV>
              {l.witness && <KV label="Witness">{l.witness}</KV>}
              {l.remarks && <KV label="Remarks">{l.remarks}</KV>}
            </CardContent>
          </Card>
        </div>
      </div>
      {dlg === "renew" && <RenewDialog db={db} loan={l} onClose={close} />}
      {dlg === "release" && <ReleaseDialog db={db} loan={l} onClose={close} />}
      {dlg === "item" && <AddItemDialog db={db} loan={l} onClose={close} />}
      <NoticeDialog db={db} loan={dlg === "notice" ? l : null} onClose={close} />
      <AuctionDialog db={db} loan={dlg === "auction" ? l : null} onClose={close} />
    </>
  );
}
