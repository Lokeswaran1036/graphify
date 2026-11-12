"use client";

import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { schemeConfig, type SchemeConfig } from "@/lib/domain/loan-requests";
import { inr, num } from "@/lib/utils";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { tenureUnit, toggleScheme } from "../lib/schemes";

export function SchemesPage() {
  const db = useData();
  const schemes = db.schemes.map((s) => schemeConfig(db, s));
  const range = (s: SchemeConfig) => `${inr(s.minAmt)} – ${s.maxAmt === "" || s.maxAmt == null ? "no limit" : inr(s.maxAmt)}`;

  const toggle = (s: SchemeConfig) => {
    const on = run(() => useDB.getState().update((d) => toggleScheme(d, s.id)));
    if (on !== undefined) toast.success(`Scheme ${on ? "enabled" : "disabled"}`);
  };

  const columns: Column<SchemeConfig>[] = [
    {
      id: "name", header: "Scheme name", accessor: (s) => s.name,
      cell: (s) => (
        <div>
          <Link href={`/schemes/${s.id}/edit`} className="font-medium text-primary hover:underline">{s.name}</Link>
          {s.desc && <div className="text-xs text-muted-foreground">{s.desc}</div>}
        </div>
      ),
    },
    { id: "cat", header: "Category", accessor: (s) => s.cat, cell: (s) => <Badge tone="info">{s.cat}</Badge> },
    { id: "rate", header: "Rate %", align: "right", accessor: (s) => num(s.rate), cell: (s) => `${num(s.rate).toFixed(2)}%` },
    { id: "calc", header: "Method", accessor: (s) => s.calc, cell: (s) => <Badge>{s.calc}</Badge> },
    { id: "freq", header: "EMI freq", accessor: (s) => s.freq },
    { id: "tenure", header: "Tenure", accessor: (s) => `${s.minTen}-${s.maxTen} ${tenureUnit(s.freq)}` },
    { id: "range", header: "Loan range", accessor: (s) => s.minAmt, exportValue: range, cell: (s) => <span className="tabular whitespace-nowrap">{range(s)}</span> },
    { id: "groups", header: "Groups", accessor: (s) => s.groups, cell: (s) => <Badge>{s.groups.replace(/ \(.*\)/, "").replace(" Only", "")}</Badge> },
    { id: "pmmy", header: "PMMY", accessor: (s) => (s.pmmy ? "Yes" : "No"), cell: (s) => (s.pmmy ? <Badge tone="success">Yes</Badge> : <span className="text-muted-foreground">—</span>) },
    { id: "status", header: "Status", accessor: (s) => (s.active ? "Active" : "Disabled"), cell: (s) => <StatusBadge status={s.active ? "Active" : "Disabled"} /> },
    {
      id: "act", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (s) => (
        <div className="flex justify-end gap-1.5">
          <Button asChild size="sm" variant="outline"><Link href={`/schemes/${s.id}/edit`}>Edit</Link></Button>
          <Button size="sm" variant="outline" className={s.active ? "text-danger hover:text-danger" : undefined} onClick={() => toggle(s)}>{s.active ? "Disable" : "Enable"}</Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="MFI loan schemes" description="Eligibility, limits, fees and pre-closure terms enforced when a loan uses a scheme." actions={<Button asChild><Link href="/schemes/new"><Plus /> New scheme</Link></Button>} />
      <Card>
        <DataTable
          name="mfi-loan-schemes" columns={columns} rows={schemes} getRowId={(s) => s.id} searchPlaceholder="Search schemes…"
          empty={<EmptyState icon={Layers} title="No schemes yet" description="Create a scheme to set loan limits, fees and eligibility." action={<Button asChild><Link href="/schemes/new"><Plus /> New scheme</Link></Button>} />}
        />
      </Card>
    </>
  );
}
