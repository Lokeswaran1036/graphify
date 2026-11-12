"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, CalendarCheck, LayoutDashboard, LineChart, PieChart, TrendingDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Grid, PageHeader } from "@/components/ui/page";

const ITEMS = [
  { title: "Overview Dashboard", text: "Portfolio, overdue, collections, cash and bank balance and operational snapshot by period.", href: "/dashboard", icon: LayoutDashboard },
  { title: "Executive Dashboard", text: "Aging buckets, product mix, customer insights, forecasts, alerts, branch performance and goals.", href: "/executive", icon: PieChart },
  { title: "Daily Collection Summary", text: "Collections received today with principal / interest split.", href: "/daily", icon: CalendarCheck },
  { title: "Forecast & Budget", text: "Expected vs actual income and expense with 30-day cash forecast.", href: "/forecast", icon: LineChart },
  { title: "Pending Collection", text: "Overdue register by loan with days past due.", href: "/report/pending", icon: TrendingDown },
  { title: "Branch Performance", text: "Portfolio and overdue by branch.", href: "/report/branch", icon: BarChart3 },
];

export default function HubPage() {
  return (
    <>
      <PageHeader
        title="Dashboard Hub"
        description="Central access to all analytics, reporting and monitoring dashboards across the MFI operations."
        meta={<Badge tone="success" dot>{ITEMS.length} live</Badge>}
      />
      <Grid cols={3}>
        {ITEMS.map((h) => (
          <Link key={h.href} href={h.href} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20">
            <Card className="flex h-full flex-col gap-3 p-5 transition-shadow group-hover:shadow-[var(--shadow-pop)]">
              <div className="flex items-start justify-between">
                <span className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary">
                  <h.icon className="size-5" />
                </span>
                <Badge tone="success" dot>Live</Badge>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-semibold">{h.title}</h2>
                <p className="mt-1 text-[13px] text-muted-foreground">{h.text}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-[13px] font-medium text-primary">
                Open <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Card>
          </Link>
        ))}
      </Grid>
    </>
  );
}
