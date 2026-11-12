"use client";

import Link from "next/link";
import { Package, Plus } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { calcFull, productPricing, type ProductConfig } from "@/lib/domain/loan-requests";
import { inr, num } from "@/lib/utils";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { toggleProduct } from "../lib/products";

export function ProductsPage() {
  const db = useData();
  const products = db.products as ProductConfig[];

  const toggle = (p: ProductConfig) => {
    const on = run(() => useDB.getState().update((d) => toggleProduct(d, p.id)));
    if (on !== undefined) toast.success(`Product ${on ? "enabled" : "disabled"}`);
  };

  const columns: Column<ProductConfig>[] = [
    { id: "name", header: "Product name", accessor: (p) => p.name, cell: (p) => <Link href={`/products/${p.id}`} className="font-medium text-primary hover:underline">{p.name}</Link> },
    { id: "amount", header: "Loan amount", align: "right", accessor: (p) => p.amount, cell: (p) => inr(p.amount) },
    { id: "rate", header: "Rate %", align: "right", accessor: (p) => num(p.rate), cell: (p) => `${num(p.rate).toFixed(2)}%` },
    { id: "tenure", header: "Tenure", align: "right", accessor: (p) => p.tenure },
    { id: "freq", header: "Frequency", accessor: (p) => p.freq },
    { id: "emi", header: "EMI", align: "right", accessor: (p) => calcFull(db, productPricing(db, p)).emi, cell: (p) => inr(calcFull(db, productPricing(db, p)).emi) },
    { id: "cut", header: "Cut model", accessor: (p) => (p.model === "Cut" ? "Yes" : "No"), cell: (p) => (p.model === "Cut" ? <Badge tone="info">Yes</Badge> : <span className="text-muted-foreground">—</span>) },
    { id: "status", header: "Status", accessor: (p) => (p.active === false ? "Disabled" : "Active"), cell: (p) => <StatusBadge status={p.active === false ? "Disabled" : "Active"} /> },
    {
      id: "act", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (p) => (
        <div className="flex justify-end gap-1.5">
          <Button asChild size="sm" variant="outline"><Link href={`/products/${p.id}`}>View</Link></Button>
          <Button asChild size="sm" variant="outline"><Link href={`/products/${p.id}/edit`}>Edit</Link></Button>
          <Button size="sm" variant="outline" className={p.active === false ? undefined : "text-danger hover:text-danger"} onClick={() => toggle(p)}>{p.active === false ? "Enable" : "Disable"}</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Loan products" description="Predefined amount, rate, tenure and fees that pre-fill new loans." actions={<Button asChild><Link href="/products/new"><Plus /> New product</Link></Button>} />
      <Card>
        <DataTable
          name="loan-products" columns={columns} rows={products} getRowId={(p) => p.id} searchPlaceholder="Search products…"
          empty={<EmptyState icon={Package} title="No loan products yet" description="Create a product to pre-fill amount, rate, tenure and fees on new loans." action={<Button asChild><Link href="/products/new"><Plus /> New product</Link></Button>} />}
        />
      </Card>
    </>
  );
}
