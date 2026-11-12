"use client";

import { Can } from "@/components/ui/can";
import { canAccess } from "@/lib/access";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, BanknoteArrowUp, BookOpen, CalendarDays, HandCoins, Landmark, Receipt, UserPlus, Wallet } from "lucide-react";
import { useData } from "@/lib/store";
import { cashTotals, fyStart, inBranch, periodRange, portfolio, sumPay, type Period } from "@/lib/selectors";
import { cn, inr, inr2 } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/menu";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { BusinessDateNotice, DashboardScope, LiveIntro, greetingFor, useNow, useWelcome } from "@/components/ui/live-date";

export default function DashboardPage() {
  const db = useData();
  const now = useNow();
  const welcome = useWelcome(20000); // the greeting shows on opening / refreshing, then folds away
  const [branch, setBranch] = React.useState("");
  const [period, setPeriod] = React.useState<Period>("Monthly");

  const b = branch || undefined;
  const t = db.businessDate;
  const p = portfolio(db, b);
  const todayCol = sumPay(db, t, t, b);
  const monthFrom = t.slice(0, 8) + "01";
  const monthCol = sumPay(db, monthFrom, t, b);
  const monthReceipts = db.payments.filter((x) => x.date >= monthFrom && x.date <= t).length;
  const cash = cashTotals(db);
  const [from, to] = periodRange(db, period);
  const disbursed = db.loans.filter((l) => inBranch(l, b) && l.status !== "Voided" && l.disbDate >= from && l.disbDate <= to).reduce((a, l) => a + l.amount, 0);
  const recovered = sumPay(db, from, to, b, "pi");
  const closed = db.loans.filter((l) => inBranch(l, b) && l.status === "Closed" && (l.closedOn ?? "") >= from && (l.closedOn ?? "") <= to).length;
  const opening = cash.total - db.txns.filter((x) => x.date >= fyStart(db)).reduce((a, x) => a + (x.dir === "in" ? x.amount : -x.amount), 0);
  const fy = +fyStart(db).slice(2, 4);

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`${greetingFor(now)}, ${db.user.name.split(" ")[0]}`}
        description={<DashboardScope what="Portfolio, collections and cash" />}
        intro={<LiveIntro />}
        introHidden={!welcome.show}
        actions={
          <>
            <Select value={branch} onValueChange={setBranch} placeholder="All branches" options={db.branches.filter((x) => x.active).map((x) => ({ value: x.id, label: x.name }))} className="w-52" aria-label="Filter by branch" />
            {canAccess(db, "/executive") && (
              <Button asChild variant="outline">
                <Link href="/executive">
                  Executive view <ArrowRight />
                </Link>
              </Button>
            )}
          </>
        }
      />

      <BusinessDateNotice />

      <div className="actions-row mb-6 flex flex-wrap gap-2 sm:mb-8">
        <Can perm="loan.create">
          <Button asChild>
            <Link href="/loans/new"><BanknoteArrowUp /> Disburse loan</Link>
          </Button>
        </Can>
        <Button asChild variant="outline"><Link href="/collection"><HandCoins /> Collect EMIs</Link></Button>
        <Can perm="member.manage"><Button asChild variant="outline"><Link href="/members/new"><UserPlus /> Add member</Link></Button></Can>
        <Can perm="finance.post"><Button asChild variant="outline"><Link href="/voucher/receipt"><Receipt /> Receipt</Link></Button></Can>
        {canAccess(db, "/daybook") && <Button asChild variant="outline"><Link href="/daybook"><BookOpen /> Day book</Link></Button>}
      </div>

      <Grid cols={4} className="mb-4">
        <StatCard label="MFI portfolio" icon={Landmark} value={inr(p.outstanding)} sub={`${p.count} active loans · of ${inr(p.sanctioned)} lent`} href="/loans" />
        <StatCard label="Overdue" icon={AlertTriangle} tone={p.overdue ? "danger" : "default"} value={inr(p.overdue)} sub={`${p.atRiskCount} loans at risk · ${inr(p.atRiskOutstanding)} outstanding`} href="/report/pending" />
        <StatCard label="Today's collections" icon={HandCoins} value={inr(todayCol)} sub={`${db.loans.filter((l) => l.disbDate === t && inBranch(l, b)).length} new loans today`} href="/daily" />
        <StatCard label="This month" icon={CalendarDays} value={inr(monthCol)} sub={`${monthReceipts} receipts collected`} href="/daily" />
      </Grid>

      <Grid cols={3} className="mb-4">
        <BalanceTile tone="warning" label="Cash in hand" value={inr2(cash.cash)} sub="All cash and petty-cash drawers" />
        <BalanceTile tone="info" label="Bank balance" value={inr2(cash.bank)} sub="All bank accounts" />
        <BalanceTile tone="primary" label="Current balance" value={inr2(cash.total)} sub="Cash + bank, total liquid position" />
      </Grid>

      <Card>
        <CardHeader
          eyebrow="Operational snapshot"
          index="01"
          title={`Financial year 20${fy}–${fy + 1}`}
          actions={<Segmented value={period} onChange={setPeriod} options={(["Today", "Weekly", "Monthly", "Yearly"] as Period[]).map((v) => ({ value: v, label: v }))} />}
        />
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary-soft px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground max-[359px]:hidden">
              <Wallet className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="eyebrow text-muted-foreground max-sm:!text-[10px] max-sm:!tracking-[0.08em]">Opening balance · this financial year</p>
              <p className="tabular mt-1 text-[clamp(1.25rem,7vw,1.875rem)] font-bold leading-tight tracking-[-0.035em] text-primary [overflow-wrap:anywhere]">{inr2(opening)}</p>
            </div>
          </div>
          <Grid cols={3}>
            <Metric label="Loan disbursement" value={inr(disbursed)} />
            <Metric label="Recovery · principal + interest" value={inr(recovered)} />
            <Metric label="Loans closed" value={String(closed)} />
          </Grid>
        </CardContent>
      </Card>
    </>
  );
}

function BalanceTile({ tone, label, value, sub }: { tone: "warning" | "info" | "primary"; label: string; value: string; sub: string }) {
  const accent = { warning: "from-warning-soft", info: "from-info-soft", primary: "from-primary-soft" }[tone];
  const text = { warning: "text-warning", info: "text-info", primary: "text-primary" }[tone];
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br to-transparent p-5", accent)}>
      <p className={cn("eyebrow", text)}>{label}</p>
      <p className="tabular mt-3 text-[30px] font-bold leading-none tracking-[-0.035em]">{value}</p>
      <p className="mt-2.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-foreground/[0.02] p-5">
      <p className="eyebrow text-muted-foreground">{label}</p>
      <p className="tabular mt-3 text-[28px] font-bold leading-none tracking-[-0.035em]">{value}</p>
    </div>
  );
}
