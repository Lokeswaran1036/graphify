"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Landmark } from "lucide-react";
import type { Loan } from "@/lib/types";
import { useData } from "@/lib/store";
import { activeLoans, loanStats, memberName } from "@/lib/engine";
import { foreclosureQuote } from "@/lib/domain/loan-ops";
import { inr } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";

export function ForeclosureListPage() {
  const db = useData();
  const router = useRouter();
  const rows = activeLoans(db);
  const columns: Column<Loan>[] = [
    { id: "no", header: "Loan", accessor: (l) => l.no, cell: (l) => <Link href={`/loans/${l.id}`} className="font-medium text-primary hover:underline" onClick={(e) => e.stopPropagation()}>{l.no}</Link> },
    { id: "member", header: "Member", accessor: (l) => memberName(db, l.memberId) },
    { id: "out", header: "Outstanding principal", align: "right", accessor: (l) => loanStats(db, l).out, cell: (l) => inr(loanStats(db, l).out) },
    { id: "fa", header: "Foreclosure amount", align: "right", accessor: (l) => foreclosureQuote(db, l).total, cell: (l) => <b>{inr(foreclosureQuote(db, l).total)}</b> },
    {
      id: "act", header: "Action", noExport: true, sortable: false, align: "right",
      cell: (l) => <Button asChild size="sm" variant="outline" className="text-danger hover:text-danger"><Link href={`/loans/${l.id}/foreclose`} onClick={(e) => e.stopPropagation()}>Foreclose</Link></Button>,
    },
  ];
  return (
    <>
      <PageHeader title="Foreclosure" description="Active loans that can be closed early. The amount is principal plus interest already due, before any pre-closure charge." />
      <DataTable
        name="foreclosure"
        columns={columns}
        rows={rows}
        getRowId={(l) => l.id}
        searchPlaceholder="Search loan or member"
        onRowClick={(l) => router.push(`/loans/${l.id}/foreclose`)}
        empty={<EmptyState icon={Landmark} title="No active loans" description="Loans that are disbursed and still being repaid appear here." action={<Button asChild variant="outline"><Link href="/loans">Open the loan book</Link></Button>} />}
      />
    </>
  );
}
