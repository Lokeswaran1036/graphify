"use client";

import * as React from "react";
import { Coins } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, KV } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Input } from "@/components/ui/form";
import { Grid, PageHeader } from "@/components/ui/page";
import { useDB } from "@/lib/store";
import type { DB } from "@/lib/types";
import { dshow, inr, inr2, isIso, num } from "@/lib/utils";
import { gold, rateRow } from "../lib/engine";
import type { GoldRate } from "../lib/types";
import { useGoldDB } from "../lib/use-gold";
import { GoldLoading, Panel } from "./shared";

type Errs = Record<string, string>;

function rateErrors(f: Record<"c24" | "c22" | "c20" | "c18" | "date", string>, today: string): Errs {
  const e: Errs = {};
  if (!(num(f.c24) > 0)) e.c24 = "24 carat rate is required";
  else if (num(f.c24) > 1e6) e.c24 = "Rate looks too high — enter the rate per gram";
  if (!(num(f.c22) > 0)) e.c22 = "22 carat rate is required";
  else if (num(f.c22) > num(f.c24)) e.c22 = "22 carat rate cannot exceed the 24 carat rate";
  if (num(f.c20) < 0) e.c20 = "Rates cannot be negative";
  else if (num(f.c20) > num(f.c22)) e.c20 = "20 carat rate cannot exceed the 22 carat rate";
  if (num(f.c18) < 0) e.c18 = "Rates cannot be negative";
  if (f.date && (!isIso(f.date) || f.date > today || f.date < "2000-01-01")) e.date = "Enter a valid rate date (not in the future)";
  return e;
}

export function GoldRatePage() {
  const db = useGoldDB();
  if (!db) return <GoldLoading />;
  return <RateScreen db={db} />;
}

function RateScreen({ db }: { db: DB }) {
  const g = gold(db);
  const cur = rateRow(db);
  const today = db.businessDate;
  const [f, setF] = React.useState({ c24: String(cur.c24 || ""), c22: String(cur.c22 || ""), c20: String(cur.c20 || ""), c18: String(cur.c18 || ""), date: today });
  const [errs, setErrs] = React.useState<Errs>({});
  const [s, setS] = React.useState({ defaultLtv: String(g.settings.defaultLtv), maxLtv: String(g.settings.maxLtv), auctionDays: String(g.settings.auctionDays) });
  const [serrs, setSerrs] = React.useState<Errs>({});

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const sample = num(f.c22) * 10;

  const saveRate = (e: React.FormEvent) => {
    e.preventDefault();
    const er = rateErrors(f, today);
    setErrs(er);
    if (Object.keys(er).length) return toast.error(Object.values(er)[0]);
    const row: GoldRate = { date: f.date || today, c24: num(f.c24), c22: num(f.c22), c20: num(f.c20), c18: num(f.c18) };
    useDB.getState().update((d) => {
      const rates = gold(d).rates;
      const i = rates.findIndex((r) => r.date === row.date);
      if (i >= 0) rates[i] = row;
      else rates.push(row);
    });
    toast.success(`Gold rate updated for ${dshow(row.date)}`);
  };

  const saveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Errs = {};
    if (!(num(s.defaultLtv) > 0 && num(s.defaultLtv) <= 100)) er.defaultLtv = "Must be between 1 and 100";
    if (!(num(s.maxLtv) > 0 && num(s.maxLtv) <= 100)) er.maxLtv = "Must be between 1 and 100";
    if (!(num(s.auctionDays) >= 1)) er.auctionDays = "Enter at least 1 day";
    setSerrs(er);
    if (Object.keys(er).length) return toast.error("LTV values must be between 1 and 100");
    useDB.getState().update((d) => {
      const st = gold(d).settings;
      st.defaultLtv = num(s.defaultLtv);
      st.maxLtv = num(s.maxLtv);
      st.auctionDays = Math.max(1, Math.round(num(s.auctionDays)));
    });
    toast.success("Settings saved");
  };

  const hist = g.rates.slice().sort((a, b) => b.date.localeCompare(a.date));
  const cols: Column<GoldRate>[] = [
    { id: "date", header: "Date", accessor: (r) => r.date, cell: (r) => dshow(r.date), sortable: true },
    { id: "c24", header: "24ct ₹/g", align: "right", accessor: (r) => r.c24, cell: (r) => inr2(r.c24), sortable: true },
    { id: "c22", header: "22ct ₹/g", align: "right", accessor: (r) => r.c22, cell: (r) => inr2(r.c22), sortable: true },
    { id: "c20", header: "20ct ₹/g", align: "right", accessor: (r) => r.c20, cell: (r) => inr2(r.c20), sortable: true },
    { id: "c18", header: "18ct ₹/g", align: "right", accessor: (r) => r.c18, cell: (r) => (r.c18 ? inr2(r.c18) : "—") },
  ];

  return (
    <>
      <PageHeader title="Gold rate" description="Daily rate per gram by purity. The latest rate values every pledged item and sets the loan-to-value." />
      <Grid cols={2} className="items-start">
        <Card>
          <form onSubmit={saveRate} noValidate>
            <CardHeader title="Update today's rate" description={`Current rate (${dshow(cur.date)}): 24ct ${inr2(cur.c24)} · 22ct ${inr2(cur.c22)} · 20ct ${inr2(cur.c20)}${cur.c18 ? ` · 18ct ${inr2(cur.c18)}` : ""}`} />
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="24 carat (₹ / gram)" required error={errs.c24}><Input type="number" step="0.01" min="0" value={f.c24} onChange={set("c24")} aria-invalid={!!errs.c24} /></Field>
                <Field label="22 carat (₹ / gram)" required error={errs.c22}><Input type="number" step="0.01" min="0" value={f.c22} onChange={set("c22")} aria-invalid={!!errs.c22} /></Field>
                <Field label="20 carat (₹ / gram)" error={errs.c20}><Input type="number" step="0.01" min="0" value={f.c20} onChange={set("c20")} aria-invalid={!!errs.c20} /></Field>
                <Field label="18 carat (₹ / gram)" hint="Optional" error={errs.c18}><Input type="number" step="0.01" min="0" value={f.c18} onChange={set("c18")} aria-invalid={!!errs.c18} /></Field>
                <Field label="Rate date" error={errs.date}><Input type="date" max={today} value={f.date} onChange={set("date")} aria-invalid={!!errs.date} /></Field>
              </div>
              <Panel>
                <KV label="Sample: 10 g of 22ct gold">{sample ? inr(sample) : "₹ —"}</KV>
                <KV label={`At ${g.settings.defaultLtv}% LTV, loan`}>{sample ? inr((sample * g.settings.defaultLtv) / 100) : "₹ —"}</KV>
              </Panel>
            </CardContent>
            <CardFooter><Button type="submit"><Coins /> Update rate</Button></CardFooter>
          </form>
        </Card>
        <Card>
          <form onSubmit={saveSettings} noValidate>
            <CardHeader title="Gold loan settings" description="Defaults used on new loans and the guideline that triggers a confirmation." />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Default LTV (%)" error={serrs.defaultLtv}><Input type="number" min="1" max="100" step="0.01" value={s.defaultLtv} onChange={(e) => setS({ ...s, defaultLtv: e.target.value })} aria-invalid={!!serrs.defaultLtv} /></Field>
              <Field label="LTV guideline cap (%)" hint="Above this a confirmation is required" error={serrs.maxLtv}><Input type="number" min="1" max="100" step="0.01" value={s.maxLtv} onChange={(e) => setS({ ...s, maxLtv: e.target.value })} aria-invalid={!!serrs.maxLtv} /></Field>
              <Field label="Auction after overdue (days)" error={serrs.auctionDays}><Input type="number" min="1" step="1" value={s.auctionDays} onChange={(e) => setS({ ...s, auctionDays: e.target.value })} aria-invalid={!!serrs.auctionDays} /></Field>
            </CardContent>
            <CardFooter><Button type="submit">Save settings</Button></CardFooter>
          </form>
        </Card>
      </Grid>
      <Card className="mt-4">
        <CardHeader title="Rate history" />
        <CardContent><DataTable columns={cols} rows={hist} name="gold-rates" searchable={false} pageSize={10} getRowId={(r) => r.date} /></CardContent>
      </Card>
    </>
  );
}
