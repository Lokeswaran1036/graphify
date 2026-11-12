"use client";

import Link from "next/link";
import { Pencil, Settings2, UserCog } from "lucide-react";
import { useData } from "@/lib/store";
import { inr } from "@/lib/utils";
import type { Staff } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { profileGross } from "../lib/payroll";

export function SalaryProfilesPage() {
  const db = useData();
  const columns: Column<Staff>[] = [
    { id: "name", header: "Staff", accessor: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span> },
    { id: "designation", header: "Designation", accessor: (r) => r.sal?.designation || r.designation || "—" },
    { id: "ctc", header: "Monthly CTC", align: "right", accessor: (r) => r.sal?.ctc ?? r.ctc, cell: (r) => inr(r.sal?.ctc ?? r.ctc) },
    { id: "gross", header: "Gross", align: "right", accessor: (r) => (r.sal ? profileGross(r.sal) : null), cell: (r) => (r.sal ? inr(profileGross(r.sal)) : "—") },
    { id: "pf", header: "PF %", align: "right", accessor: (r) => r.sal?.pfPct ?? null, cell: (r) => (r.sal ? `${r.sal.pfPct}%` : "—") },
    { id: "profile", header: "Profile", accessor: (r) => (r.sal ? "Configured" : "Not set"), cell: (r) => (r.sal ? <Badge tone="success">Configured</Badge> : <Badge tone="warning">Not set</Badge>) },
    {
      id: "actions", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <Button asChild size="sm" variant={r.sal ? "outline" : "default"}>
          <Link href={`/salary-profiles/${r.id}`}>{r.sal ? <><Pencil /> Edit</> : <><Settings2 /> Set up</>}</Link>
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader title="Salary profiles" description="CTC, earning components and deduction rules that drive monthly payroll." />
      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={columns}
            rows={db.staff}
            name="salary-profiles"
            getRowId={(r) => r.id}
            empty={<EmptyState icon={UserCog} title="No staff yet" description="Add staff first, then set up their salary profiles." action={<Button asChild><Link href="/staff">Go to staff</Link></Button>} />}
          />
        </CardContent>
      </Card>
    </>
  );
}
