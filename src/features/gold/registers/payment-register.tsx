"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { DB } from "@/lib/types";
import { accountOf } from "@/lib/engine";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable } from "@/components/ui/data-table";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { run } from "@/lib/actions";
import { useDB } from "@/lib/store";
import { inr } from "@/lib/utils";
import { MODES, gold, reversePay } from "../lib/engine";
import type { GoldPayment } from "../lib/types";
import { withGold } from "./bits";
import { payColumns, payFooter } from "./pay-columns";
import { printReceipt } from "./print";

/** Shared body of the Gold Payments and Gold Receipts registers. */
export const PaymentRegister = withGold(function PaymentRegister({ db, title, description, withActions, children }: { db: DB; title: string; description: string; withActions: boolean; children?: React.ReactNode }) {
  const confirm = useConfirm();
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [mode, setMode] = React.useState("");

  const rows = React.useMemo(
    () => gold(db).payments.filter((p) => (!from || p.date >= from) && (!to || p.date <= to) && (!mode || p.mode === mode)).sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no)),
    [db, from, to, mode],
  );

  const reverse = React.useCallback(async (p: GoldPayment) => {
    const ok = await confirm({
      title: `Reverse receipt ${p.no}?`, tone: "danger", confirmLabel: "Reverse",
      description: `Reverse receipt ${p.no} of ${inr(p.total)}? ${accountOf(db, p.accountId)?.name ?? "The account"} will be debited and the loan restored.`,
    });
    if (ok) run(() => useDB.getState().update((d) => reversePay(d, gold(d).payments.find((x) => x.id === p.id) as GoldPayment)), "Receipt reversed");
  }, [confirm, db]);
  const columns = React.useMemo(() => payColumns(db, { onPrint: (p) => printReceipt(db, p), onReverse: withActions ? reverse : undefined }), [db, withActions, reverse]);
  const invalid = from && to && from > to;

  return (
    <>
      <PageHeader title={title} description={description} actions={withActions && <Button asChild><Link href="/gold/pay"><Plus /> Record payment</Link></Button>} />
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From" className="w-44"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" /></Field>
          <Field label="To" className="w-44"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" /></Field>
          <Field label="Mode" className="w-52"><Select value={mode} onValueChange={setMode} placeholder="All modes" options={MODES.map((m) => ({ value: m, label: m }))} aria-label="Payment mode" /></Field>
          <Button variant="outline" onClick={() => { setFrom(""); setTo(""); setMode(""); }}>Clear</Button>
        </div>
        {invalid && <p role="alert" className="mt-2 text-xs text-danger">From date cannot be after To date</p>}
      </Card>
      <DataTable
        name={title.toLowerCase().replace(/\s+/g, "-")}
        columns={columns}
        rows={invalid ? [] : rows}
        getRowId={(p) => p.id}
        footer={payFooter}
        rowClassName={(p) => (p.reversed ? "bg-danger-soft/40 text-muted-foreground" : undefined)}
        searchPlaceholder="Search receipts, loans, members…"
        toolbar={<span className="text-[13px] text-muted-foreground">{rows.length} total</span>}
      />
      {children}
    </>
  );
});
