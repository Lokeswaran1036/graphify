"use client";

import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { dshort, inr } from "@/lib/utils";
import { gold, loanById } from "../lib/engine";
import { MemberLink, withGold } from "./bits";
import { PaymentRegister } from "./payment-register";
import type { DB } from "@/lib/types";
import type { GoldForeclosure } from "../lib/types";

const ForeclosureReceipts = withGold(function ForeclosureReceipts({ db }: { db: DB }) {
  const rows = gold(db).fcls.slice().reverse();
  return (
    <Card className="mt-6">
      <CardHeader title="Foreclosure receipts" description="Multi-loan foreclosure receipts (BFC)" />
      <div className="px-5 pb-5">
        <DataTable<GoldForeclosure>
          name="foreclosure-receipts" searchable={false} rows={rows} getRowId={(r) => r.id}
          columns={[
            { id: "no", header: "Receipt No", accessor: (r) => r.no, cell: (r) => <Link className="font-medium text-primary hover:underline" href={`/gold/fcl-receipt/${r.id}`}>{r.no}</Link> },
            { id: "date", header: "Date", accessor: (r) => r.date, exportValue: (r) => dshort(r.date), cell: (r) => dshort(r.date) },
            { id: "member", header: "Member", accessor: (r) => db.members.find((m) => m.id === r.memberId)?.name ?? "", cell: (r) => <MemberLink db={db} id={r.memberId} /> },
            { id: "loans", header: "Loans", accessor: (r) => r.rows.map((y) => loanById(db, y.loanId)?.no).join(", ") },
            { id: "mode", header: "Mode", accessor: (r) => r.mode },
            { id: "total", header: "Total", align: "right", accessor: (r) => r.total, cell: (r) => <b>{inr(r.total)}</b> },
          ]}
        />
      </div>
    </Card>
  );
});

export default function GoldReceiptsPage() {
  return (
    <PaymentRegister title="Gold Receipts Register" description="Receipts issued against gold loans, plus foreclosure receipts." withActions={false}>
      <ForeclosureReceipts />
    </PaymentRegister>
  );
}
