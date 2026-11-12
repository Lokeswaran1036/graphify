"use client";

import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { groupName } from "@/lib/engine";
import { useData } from "@/lib/store";
import { dshort } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { attendanceCount, averageScore, cgtSessions } from "../lib/cgt";
import type { CgtSession } from "../types";

export function CgtRegisterPage() {
  const db = useData();
  const rows = [...cgtSessions(db)].reverse();

  const columns: Column<CgtSession>[] = [
    { id: "no", header: "Session", accessor: (s) => s.no },
    { id: "date", header: "Date", accessor: (s) => s.date, cell: (s) => dshort(s.date) },
    { id: "group", header: "Group", accessor: (s) => groupName(db, s.groupId) },
    { id: "trainer", header: "Trainer", accessor: (s) => s.trainer },
    { id: "att", header: "Attendance", accessor: (s) => (Object.keys(s.att ?? {}).length ? `${attendanceCount(s)}/${Object.keys(s.att).length}` : "—") },
    { id: "score", header: "Avg score", align: "right", accessor: (s) => averageScore(s) ?? "—" },
    { id: "status", header: "Status", accessor: (s) => s.status, cell: (s) => <StatusBadge status={s.status} /> },
    { id: "grt", header: "GRT date", accessor: (s) => (s.grt ? dshort(s.grt.date) : "—") },
    {
      id: "actions",
      header: "Actions",
      noExport: true,
      align: "right",
      cell: (s) => (
        <Button asChild variant="outline" size="sm">
          <Link href={s.status === "Scheduled" ? `/cgt/conduct/${s.id}` : `/cgt/grt/${s.id}`}>{s.status === "Scheduled" ? "Conduct" : s.status === "Conducted" ? "Record GRT" : "View"}</Link>
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="CGT / GRT register"
        description="Every training session and its group recognition test result."
        actions={<Button asChild><Link href="/cgt/schedule"><Plus /> Schedule</Link></Button>}
      />
      <Card className="p-4">
        <DataTable
          name="cgt-register"
          rows={rows}
          columns={columns}
          getRowId={(s) => s.id}
          empty={<EmptyState icon={ClipboardList} title="No CGT sessions yet" description="Schedule a session for a group to begin its training and GRT." action={<Button asChild><Link href="/cgt/schedule"><Plus /> Schedule session</Link></Button>} />}
        />
      </Card>
    </>
  );
}
