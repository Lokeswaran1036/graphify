"use client";

import Link from "next/link";
import { AlertTriangle, Banknote, CalendarDays, CheckCircle2, Gem, HandCoins, Landmark, Plus } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { BusinessDateNotice, DashboardScope, LiveIntro, greetingFor, useNow, useWelcome } from "@/components/ui/live-date";
import { acctBal, memberName } from "@/lib/engine";
import { dshort, dshow, inr, inr2, inrShort } from "@/lib/utils";
import { activeG, curLtv, dues, gold, itemsWeight, loanById, odBucket, outP, purRate, totalLoanAmt, valueNow } from "../lib/engine";
import { useGoldDB } from "../lib/use-gold";
import { GoldLoading, LtvBar } from "./shared";

const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);

export function GoldDashboardPage() {
  const db = useGoldDB();
  const now = useNow();
  const welcome = useWelcome(20000);
  if (!db) return <GoldLoading />;
  const g = gold(db);
  const t = db.businessDate;
  const ms = `${t.slice(0, 8)}01`;
  const act = activeG(db);
  const dd = act.map((l) => ({ l, d: dues(db, l) }));
  const od = dd.filter((x) => x.d.odNow);
  const odAmt = sum(od, (x) => x.d.od);
  const pays = (a: string, b: string) => g.payments.filter((p) => !p.reversed && p.date >= a && p.date <= b);
  const loansIn = (a: string, b: string) => g.loans.filter((l) => l.date >= a && l.date <= b);
  const todayP = pays(t, t);
  const monP = pays(ms, t);
  const newT = loansIn(t, t);
  const newM = loansIn(ms, t);
  const bal = (kinds: string[]) => db.accounts.filter((a) => a.active && kinds.includes(a.kind)).reduce((s, a) => s + acctBal(db, a.id), 0);
  const cash = bal(["Cash", "Petty"]);
  const bank = bal(["Bank"]);
  const out = sum(act, outP);
  const val = sum(act, (l) => valueNow(db, l));
  const ltvAll = val ? (out / val) * 100 : 0;
  const hi = act.filter((l) => curLtv(db, l) >= 80);
  const closedM = g.loans.filter((l) => l.status === "Closed" && (l.closedOn ?? "") >= ms && (l.closedOn ?? "") <= t);
  const rpl = g.batches.filter((b) => b.status === "Active");
  const rGold = sum(rpl, (b) => sum(b.loanIds.map((id) => loanById(db, id)).filter((x) => !!x), (l) => itemsWeight(l!.items)));
  const alerts: { title: string; text: string; href: string; label: string }[] = [];
  if (cash < 100000) alerts.push({ title: "Cash-in-hand low", text: `Currently ${inr2(cash)}. Recommend topping up float.`, href: "/cashbook", label: "Open cash book" });
  if (hi.length) alerts.push({ title: `${hi.length} gold loan(s) crossed LTV 80%`, text: `Triggered by the current 22ct rate (${inr(purRate(db, "22"))}/g). Consider a repledge or top-up call.`, href: "/gold/report/ltv", label: "Review loans" });
  if (od.length) alerts.push({ title: `${od.length} overdue gold loan(s)`, text: `${inr(odAmt)} overdue. Issue notices.`, href: "/gold/notices", label: "Open notices" });
  const brs = db.branches.filter((b) => b.active).map((b) => {
    const ls = act.filter((l) => l.branchId === b.id);
    return { b, n: ls.length, od: ls.filter((l) => dues(db, l).odNow).length, port: sum(ls, outP), today: newT.filter((l) => l.branchId === b.id).length };
  });
  const recent = g.loans.slice().sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no)).slice(0, 8);
  const tone = ltvAll > 85 ? "danger" : ltvAll > 75 ? "warning" : "success";

  return (
    <>
      <PageHeader title={`${greetingFor(now)}, ${db.user.name.split(" ")[0]}`} description={<DashboardScope what="Pledged gold, collections and liquidity" />} intro={<LiveIntro />} introHidden={!welcome.show} actions={
        <>
          <Button asChild><Link href="/gold/loans/new"><Plus /> Disburse gold loan</Link></Button>
          <Button asChild variant="outline"><Link href="/gold/pay">Collect payment</Link></Button>
          <Button asChild variant="outline"><Link href="/gold/batches/new">New repledge</Link></Button>
        </>
      } />
      <BusinessDateNotice />
      <Grid cols={4} className="mb-4">
        <StatCard label="Gold portfolio" icon={Gem} value={inrShort(out)} sub={`${act.length} active · of ${inrShort(sum(act, totalLoanAmt))} lent`} href="/gold/loans" />
        <StatCard label="Overdue" icon={AlertTriangle} tone={od.length ? "danger" : "default"} value={inr(odAmt)} sub={od.length ? `${od.length} loan(s) overdue` : "All clear"} href="/gold/report/overdue" />
        <StatCard label="Today's collections" icon={HandCoins} value={inr(sum(todayP, (p) => p.total))} sub={`${newT.length} new loans today`} href="/gold/payments" />
        <StatCard label="Month collections" icon={CalendarDays} value={inr(sum(monP, (p) => p.total))} sub={`${newM.length} new this month`} href="/gold/payments" />
      </Grid>
      <Grid cols={3} className="mb-4">
        <StatCard label="Cash in hand" icon={Banknote} value={inr2(cash)} sub="All cash and petty-cash drawers" />
        <StatCard label="Bank balance" icon={Landmark} value={inr2(bank)} sub="All bank accounts" />
        <StatCard label="Current balance (cash + bank)" tone="primary" value={inr2(cash + bank)} sub="Total liquid position right now" />
      </Grid>
      <Card className="mb-4">
        <CardHeader eyebrow="This month" index="01" title="Operational snapshot" description={`${dshow(ms)} – ${dshow(t)}`} />
        <CardContent>
          <Grid cols={3}>
            <div className="rounded-xl border border-border p-4"><p className="eyebrow">Loan disbursement</p><p className="tabular mt-1 text-2xl font-semibold">{inrShort(sum(newM, totalLoanAmt))}</p><p className="text-xs text-muted-foreground">{newM.length} loans</p></div>
            <div className="rounded-xl border border-border p-4"><p className="eyebrow">Recovery</p><KV label="Principal">{inr(sum(monP, (p) => p.principal))}</KV><KV label="Interest">{inr(sum(monP, (p) => p.interest))}</KV><KV label="Total">{inr(sum(monP, (p) => p.principal + p.interest))}</KV></div>
            <div className="rounded-xl border border-border p-4"><p className="eyebrow">Loans closed</p><p className="tabular mt-1 text-2xl font-semibold">{inrShort(sum(closedM, totalLoanAmt))}</p><p className="text-xs text-muted-foreground">{closedM.length} loans</p></div>
          </Grid>
        </CardContent>
      </Card>
      <Grid cols={3} className="mb-4">
        <Card>
          <CardHeader eyebrow="Vault" index="02" title="Gold vault" />
          <CardContent className="space-y-1">
            <KV label="Gold pledged">{itemsWeight(act.flatMap((l) => l.items)).toFixed(3)} g</KV>
            <KV label={`Market value (22ct ${inr(purRate(db, "22"))}/g)`}>{inr(val)}</KV>
            <KV label="Loan-to-value"><span className={`text-${tone}`}>{ltvAll.toFixed(1)}%</span></KV>
            <LtvBar value={ltvAll} cap={85} />
            <KV label="Repledged to bank">{rGold.toFixed(3)} g ({rpl.length} batch)</KV>
          </CardContent>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader eyebrow="Watch" index="03" title="Alerts" />
          <CardContent className="space-y-2">
            {alerts.length === 0 ? <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="size-4" /> Portfolio healthy — no alerts</p> : alerts.map((a) => (
              <Alert key={a.title} tone="warning" title={a.title}>{a.text} <Link href={a.href} className="font-medium underline">{a.label}</Link></Alert>
            ))}
          </CardContent>
        </Card>
      </Grid>
      <Card className="mb-4">
        <CardHeader eyebrow="Branches" index="04" title="Branch performance" />
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="eyebrow text-left"><th className="pb-2">Branch</th><th>Type</th><th className="text-right">Active</th><th className="text-right">Overdue</th><th className="text-right">Portfolio</th><th className="text-right">Today</th></tr></thead>
            <tbody className="tabular">
              {brs.map((r) => <tr key={r.b.id} className="border-t border-border"><td className="py-2">{r.b.name}</td><td><Badge tone="info">{r.b.type}</Badge></td><td className="text-right">{r.n}</td><td className="text-right">{r.od}</td><td className="text-right">{inr(r.port)}</td><td className="text-right">{r.today}</td></tr>)}
            </tbody>
            <tfoot className="tabular font-medium"><tr className="border-t border-border"><td className="py-2" colSpan={2}>Total</td><td className="text-right">{act.length}</td><td className="text-right">{od.length}</td><td className="text-right">{inr(out)}</td><td className="text-right">{newT.length}</td></tr></tfoot>
          </table>
        </CardContent>
      </Card>
      <Grid cols={2}>
        <Card>
          <CardHeader eyebrow="Latest" index="05" title="Recent gold loans" />
          <CardContent className="overflow-x-auto">
            {recent.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No gold loans yet.</p> : (
              <table className="w-full min-w-[460px] text-sm">
                <thead><tr className="eyebrow text-left"><th className="pb-2">Loan</th><th>Member</th><th className="text-right">Amount</th><th>Due</th><th>Status</th><th /></tr></thead>
                <tbody className="tabular">
                  {recent.map((l) => (
                    <tr key={l.id} className="border-t border-border">
                      <td className="py-2"><Link href={`/gold/loans/${l.id}`} className="text-primary hover:underline">{l.no}</Link></td><td>{memberName(db, l.memberId)}</td><td className="text-right">{inr(l.amount)}</td><td>{dshort(l.due)}</td><td><StatusBadge status={l.status} /></td>
                      <td>{l.status === "Active" && <Button asChild size="sm" variant="outline"><Link href={`/gold/loans/${l.id}/pay`}>Pay</Link></Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader eyebrow="Risk" index="06" title="Overdue queue" />
          <CardContent className="overflow-x-auto">
            {od.length === 0 ? <p className="flex items-center justify-center gap-2 py-6 text-sm text-success"><AlertTriangle className="hidden" />No overdue loans</p> : (
              <table className="w-full min-w-[420px] text-sm">
                <thead><tr className="eyebrow text-left"><th className="pb-2">Loan</th><th>Member</th><th className="text-right">Payable</th><th className="text-right">Days</th><th>Class</th></tr></thead>
                <tbody className="tabular">
                  {od.sort((a, b) => b.d.odDays - a.d.odDays).map((x) => (
                    <tr key={x.l.id} className="border-t border-border bg-danger-soft/40">
                      <td className="py-2"><Link href={`/gold/loans/${x.l.id}`} className="text-primary hover:underline">{x.l.no}</Link></td><td>{memberName(db, x.l.memberId)}</td><td className="text-right">{inr(x.d.total)}</td><td className="text-right text-danger">{x.d.odDays}</td>
                      <td><Badge tone={x.d.odDays > 90 ? "danger" : "warning"}>{odBucket(x.d.odDays)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </Grid>
    </>
  );
}
