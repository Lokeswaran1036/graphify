"use client";

import Link from "next/link";
import { Pencil } from "lucide-react";
import { useData } from "@/lib/store";
import { calcFull, productPricing, type ProductConfig } from "@/lib/domain/loan-requests";
import { inr2, num } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { Grid, PageHeader } from "@/components/ui/page";
import { SchedulePreview } from "@/features/loans/components/schedule-preview";
import { NotFound } from "../components/form-bits";
import { isFlat, type StoredProduct } from "../lib/products";

const pctText = (v: unknown) => `${num(v).toFixed(2)}%`;

export function ProductDetailPage({ id }: { id: string }) {
  const db = useData();
  const p = db.products.find((x) => x.id === id) as StoredProduct | undefined;
  if (!p) return <NotFound what="Product" href="/products" label="Back to products" />;
  const c = calcFull(db, productPricing(db, p as ProductConfig));
  const fee = (type: string | undefined, val: unknown, pct: unknown) => (type && isFlat(type) ? inr2(val) : pctText(pct));
  const active = p.active !== false;

  return (
    <>
      <PageHeader
        title={p.name} backHref="/products" meta={<StatusBadge status={active ? "Active" : "Disabled"} />}
        description="Product terms and the financials they produce."
        actions={<Button asChild variant="outline"><Link href={`/products/${p.id}/edit`}><Pencil /> Edit</Link></Button>}
      />
      <Grid cols={2} className="mb-4">
        <Card>
          <CardHeader title="Product details" />
          <CardContent className="divide-y divide-border/60">
            <KV label="Description">{p.desc || "—"}</KV>
            <KV label="Loan amount">{inr2(p.amount)}</KV>
            <KV label="Interest rate">{pctText(p.rate)} p.a.</KV>
            <KV label="Calculation method">{p.method}</KV>
            <KV label="Tenure">{p.tenure} instalments</KV>
            <KV label="EMI frequency">{p.freq}</KV>
            <KV label="Processing fee">{fee(p.pfType, p.pfVal, p.pf)}</KV>
            <KV label="Insurance premium">{fee(p.insType, p.insVal, p.ins)}</KV>
            <KV label="Document charge">{fee(p.docType, p.docVal, p.docPct || 0)}</KV>
            <KV label="GST on fee">{pctText(p.gst)}</KV>
            <KV label="Penalty">{`${p.penalty || 0}${p.penUnit || "%"} per day · grace ${p.grace || 0}d`}</KV>
            <KV label="Pre-closure fine / lock-in">{`${p.preFine || 0}% · ${p.lockIn || 0} days`}</KV>
            <KV label="Cut model">{p.model === "Cut" ? "Yes" : "No"}</KV>
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader title="Computed financials" description="Using today's date as the disbursement date." />
          <CardContent className="divide-y divide-border/60">
            <KV label="EMI amount">{inr2(c.emi)}</KV>
            <KV label="Total interest">{inr2(c.totalInt)}</KV>
            <KV label="Net disbursed"><span className="text-success">{inr2(c.net)}</span></KV>
          </CardContent>
        </Card>
      </Grid>
      {c.schedule.length > 0 && (
        <Card>
          <CardHeader title="EMI schedule" description={p.sched ? "Custom schedule" : `${c.schedule.length} instalments`} />
          <CardContent><SchedulePreview rows={c.schedule} principal={num(p.amount)} maxHeight="21rem" /></CardContent>
        </Card>
      )}
    </>
  );
}
