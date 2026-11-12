"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { DB } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Grid, PageHeader } from "@/components/ui/page";
import { withGold } from "../registers/bits";
import { AuctionPlReport, DailyReport, DisbursementReport, HistoryReport, InterestIncomeReport, InventoryReport, ValuationReport } from "./flow-reports";
import { BalanceSheetReport, ProfitLossReport } from "./finance-pages";
import { AuctionEligibleReport, LtvReport, NpaReport, OutstandingReport, OverdueReport, PendingReport, RiskReport } from "./portfolio-reports";

interface Def { key: string; title: string; desc: string; danger?: boolean; render: (db: DB) => React.ReactNode }
const SECTIONS: { name: string; items: Def[] }[] = [
  { name: "Portfolio & outstanding", items: [
    { key: "out", title: "Loan Outstanding", desc: "All active loans, outstanding amounts and accrued interest", render: (db) => <OutstandingReport db={db} /> },
    { key: "overdue", title: "Overdue Report", desc: "Overdue loans by bucket (1–30, 31–60, 61–90, 90+)", render: (db) => <OverdueReport db={db} /> },
    { key: "ltv", title: "LTV Report", desc: "Loan-to-valuation, current vs disbursement LTV", render: (db) => <LtvReport db={db} risk={false} /> },
    { key: "pending", title: "Pending Collection", desc: "Loans with pending interest or penalty dues", render: (db) => <PendingReport db={db} /> },
  ] },
  { name: "Collections & disbursements", items: [
    { key: "daily", title: "Daily Collection", desc: "Date-range collections: principal, interest, penalty", render: (db) => <DailyReport db={db} /> },
    { key: "disb", title: "Disbursement Report", desc: "New loans disbursed in a date range", render: (db) => <DisbursementReport db={db} /> },
    { key: "intinc", title: "Interest Income", desc: "Collected vs accrued interest and penalty", render: (db) => <InterestIncomeReport db={db} /> },
    { key: "hist", title: "Customer History", desc: "Complete loan and payment history for a customer", render: (db) => <HistoryReport db={db} /> },
  ] },
  { name: "Risk & compliance", items: [
    { key: "risk", title: "Risk Analysis", desc: "Risk score 0–100: Low / Medium / High / Critical", render: (db) => <RiskReport db={db} /> },
    { key: "highrisk", title: "High Risk Loans", desc: "NPA, LTV breach, auction and overdue watch-list", danger: true, render: (db) => <LtvReport db={db} risk /> },
    { key: "npa", title: "NPA Report", desc: "RBI NPA categories with provisioning amounts", danger: true, render: (db) => <NpaReport db={db} /> },
    { key: "auction", title: "Auction Eligible", desc: "Loans eligible for auction by overdue threshold", danger: true, render: (db) => <AuctionEligibleReport db={db} /> },
  ] },
  { name: "Gold & auction", items: [
    { key: "valuation", title: "Gold Valuation", desc: "Current market valuation of pledged gold", render: (db) => <ValuationReport db={db} /> },
    { key: "inventory", title: "Gold Inventory", desc: "Gold items held in vault or repledged", render: (db) => <InventoryReport db={db} /> },
    { key: "auctionpl", title: "Auction P&L", desc: "Profit / loss on auctioned loans", render: (db) => <AuctionPlReport db={db} /> },
  ] },
  { name: "Financial", items: [
    { key: "pl", title: "Profit & Loss", desc: "Income, expenses, net profit", render: (db) => <ProfitLossReport db={db} /> },
    { key: "bs", title: "Balance Sheet", desc: "Assets, liabilities, equity", render: (db) => <BalanceSheetReport db={db} /> },
  ] },
];
const ALL = SECTIONS.flatMap((s) => s.items);

export const ReportsHubPage = withGold(function ReportsHub() {
  return (
    <>
      <PageHeader title="Gold Loan Reports" description={`${ALL.length} operational and analytical reports.`} />
      {SECTIONS.map((s) => (
        <section key={s.name} className="mb-6">
          <p className="eyebrow mb-3">{s.name}</p>
          <Grid cols={4}>
            {s.items.map((r) => (
              <Card key={r.key} className="flex flex-col gap-3 p-4">
                <h2 className="text-[15px] font-semibold">{r.title}</h2>
                <p className="min-h-10 flex-1 text-[13px] text-muted-foreground">{r.desc}</p>
                <Button asChild variant={r.danger ? "destructive" : "default"}><Link href={`/gold/report/${r.key}`}>Open</Link></Button>
              </Card>
            ))}
          </Grid>
        </section>
      ))}
    </>
  );
});

export const ReportPage = withGold(function ReportPage({ db }: { db: DB }) {
  const { key } = useParams<{ key: string }>();
  const def = ALL.find((r) => r.key === key);
  if (!def) return <EmptyState title="Unknown report" action={<Button asChild variant="outline"><Link href="/gold/reports">All reports</Link></Button>} />;
  return <React.Fragment key={key}>{def.render(db)}</React.Fragment>;
});
