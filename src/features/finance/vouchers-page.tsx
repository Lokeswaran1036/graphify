"use client";

import { Can } from "@/components/ui/can";
import * as React from "react";
import Link from "next/link";
import { Plus, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { accountOf } from "@/lib/engine";
import { run } from "@/lib/actions";
import { dshort, inr2 } from "@/lib/utils";
import type { Voucher } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { headOf, reverseBlock, reverseVoucher } from "./lib";

export function VouchersPage() {
  const db = useData();
  const confirm = useConfirm();
  const rows = React.useMemo(() => [...db.vouchers].reverse(), [db.vouchers]);
  const headNames = (v: Voucher) => v.lines.map((l) => headOf(db, l.head)?.[1]).join(", ");

  const reverse = async (v: Voucher) => {
    const why = reverseBlock(db, v);
    if (why) return void toast.error(why);
    if (!(await confirm({ title: `Reverse voucher ${v.no}?`, description: `${inr2(v.total)} will be posted back to ${accountOf(db, v.accountId)?.name ?? "the account"}.`, confirmLabel: "Reverse", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => reverseVoucher(d, v.id)), "Voucher reversed");
  };

  const columns: Column<Voucher>[] = [
    { id: "no", header: "No", accessor: (r) => r.no, cell: (r) => <span className="font-medium">{r.no}</span> },
    { id: "date", header: "Date", accessor: (r) => r.date, exportValue: (r) => dshort(r.date), cell: (r) => dshort(r.date) },
    { id: "type", header: "Type", accessor: (r) => r.type, cell: (r) => <Badge tone={r.type === "Receipt" ? "success" : "warning"}>{r.type}</Badge> },
    { id: "account", header: "Account", accessor: (r) => accountOf(db, r.accountId)?.name ?? "—" },
    { id: "heads", header: "Heads", accessor: headNames },
    { id: "narration", header: "Narration", accessor: (r) => r.narration },
    { id: "amount", header: "Amount", align: "right", accessor: (r) => r.total, cell: (r) => inr2(r.total) },
    { id: "status", header: "Status", accessor: (r) => (r.reversed ? "Reversed" : "Posted"), cell: (r) => r.reversed ? <StatusBadge status="Reversed" /> : <Badge tone="success" dot>Posted</Badge> },
    {
      id: "actions", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) => (r.reversed ? null : <Button variant="outline" size="sm" onClick={() => reverse(r)}><Undo2 /> Reverse</Button>),
    },
  ];

  return (
    <>
      <PageHeader
        title="Vouchers"
        description="Receipt and payment vouchers posted to cash and bank accounts."
        actions={
          <>
            <Can perm="finance.post"><Button asChild variant="success"><Link href="/voucher/receipt"><Plus /> Receipt</Link></Button></Can>
            <Can perm="finance.post"><Button asChild variant="outline"><Link href="/voucher/payment"><Plus /> Payment</Link></Button></Can>
          </>
        }
      />
      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={columns}
            rows={rows}
            name="vouchers"
            getRowId={(r) => r.id}
            empty={<EmptyState title="No vouchers yet" description="Post a receipt or payment voucher to see it here." action={<Button asChild><Link href="/voucher/receipt">New receipt voucher</Link></Button>} />}
          />
        </CardContent>
      </Card>
    </>
  );
}
