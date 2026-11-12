"use client";

import Link from "next/link";
import { History, Plus } from "lucide-react";
import { useData } from "@/lib/store";
import { memberName } from "@/lib/engine";
import { anyLoan } from "@/lib/domain/loan-requests";
import { dshort, inr } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { topupsOf, type TopupRecord } from "../lib/topup";

export function TopupHistoryPage() {
  const db = useData();
  const rows = topupsOf(db).slice().reverse();
  const loanLink = (id: string) => {
    const l = anyLoan(db, id);
    return l ? <Link href={`/loans/${id}`} className="font-medium text-primary hover:underline">{l.no}</Link> : "—";
  };

  const columns: Column<TopupRecord>[] = [
    { id: "date", header: "Date", accessor: (r) => r.date, cell: (r) => dshort(r.date) },
    { id: "member", header: "Member", accessor: (r) => memberName(db, r.memberId) },
    { id: "old", header: "Old loan", accessor: (r) => anyLoan(db, r.oldId)?.no ?? "", cell: (r) => loanLink(r.oldId) },
    { id: "new", header: "New loan", accessor: (r) => anyLoan(db, r.newId)?.no ?? "", cell: (r) => loanLink(r.newId) },
    { id: "settled", header: "Settled", align: "right", accessor: (r) => r.settled, cell: (r) => inr(r.settled) },
    { id: "amount", header: "New amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "net", header: "Net cash", align: "right", accessor: (r) => r.net, cell: (r) => inr(r.net) },
  ];

  return (
    <>
      <PageHeader title="Top-up history" description="Loans closed and reissued through a top-up." actions={<Button asChild><Link href="/loans/topup"><Plus /> New top-up</Link></Button>} />
      <Card>
        <DataTable
          name="topup-history" columns={columns} rows={rows} getRowId={(r) => r.id} searchPlaceholder="Search top-ups…"
          empty={<EmptyState icon={History} title="No top-ups yet" description="A top-up appears here once the new loan has been disbursed and the old loan settled." action={<Button asChild><Link href="/loans/topup"><Plus /> New top-up</Link></Button>} />}
        />
      </Card>
    </>
  );
}
