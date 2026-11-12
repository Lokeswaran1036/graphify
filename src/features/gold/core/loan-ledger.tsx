"use client";

import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page";
import { escapeHtml, printDocument } from "@/lib/print";
import { dshort, inr } from "@/lib/utils";
import { loanById, loanRows } from "../lib/engine";
import { useGoldDB } from "../lib/use-gold";
import { GoldLoading, LoanStatusBadge, NotFound } from "./shared";

export function LoanLedgerPage() {
  const db = useGoldDB();
  const { id } = useParams<{ id: string }>();
  if (!db) return <GoldLoading />;
  const l = loanById(db, id);
  if (!l) return <NotFound what="Loan" href="/gold/loans" label="Back to loan book" />;
  const rows = loanRows(db, l);
  const cell = (n?: number) => (n ? inr(n) : "");
  const print = () =>
    printDocument(db, `Loan Ledger — ${l.no}`, `<table><tr><th>Date</th><th>Type</th><th>Ref</th><th>Debit</th><th>Credit</th><th>Principal</th><th>Interest</th><th>Penalty</th><th>Balance</th></tr>${rows
      .map((r) => `<tr><td>${dshort(r.d)}</td><td>${escapeHtml(r.t)}</td><td>${escapeHtml(r.ref)}</td><td class="r">${cell(r.dr)}</td><td class="r">${cell(r.cr)}</td><td class="r">${r.pa && r.pa < 0 ? inr(-r.pa) : ""}</td><td class="r">${cell(r.pi)}</td><td class="r">${cell(r.pp)}</td><td class="r">${inr(r.bal)}</td></tr>`)
      .join("")}</table>`);
  return (
    <>
      <PageHeader title={`Ledger — ${l.no}`} backHref={`/gold/loans/${l.id}`} meta={<LoanStatusBadge loan={l} />} actions={<Button variant="outline" onClick={print}><Printer /> Print</Button>} />
      <Card>
        <CardContent className="overflow-x-auto pt-4">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="eyebrow text-left"><th className="pb-2">Date</th><th>Type</th><th>Ref</th><th className="text-right">Debit (given)</th><th className="text-right">Credit (received)</th><th className="text-right">Principal</th><th className="text-right">Interest</th><th className="text-right">Penalty</th><th className="text-right">Principal balance</th></tr></thead>
            <tbody className="tabular">
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="py-2">{dshort(r.d)}</td><td>{r.t}</td><td>{r.ref}</td>
                  <td className="text-right">{cell(r.dr)}</td><td className="text-right">{cell(r.cr)}</td>
                  <td className="text-right">{r.pa && r.pa < 0 ? inr(-r.pa) : ""}</td><td className="text-right">{cell(r.pi)}</td><td className="text-right">{cell(r.pp)}</td>
                  <td className="text-right font-medium">{inr(r.bal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
