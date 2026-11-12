"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import type { DB } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page";
import { inr } from "@/lib/utils";
import { activeG, itemsWeight, outP } from "../lib/engine";
import { MemberLink, fx, withGold } from "./bits";

function ForeclosureList({ db }: { db: DB }) {
  const act = activeG(db);
  const rows = db.members.map((m) => ({ m, ls: act.filter((l) => l.memberId === m.id) })).filter((x) => x.ls.length);
  return (
    <>
      <PageHeader title="Gold Foreclosure" description="Pick a member to close one or more of their active gold loans in a single receipt." />
      <DataTable
        name="foreclosure-members" rows={rows} getRowId={(r) => r.m.id} searchPlaceholder="Search members…"
        empty={<p className="px-6 py-12 text-center text-sm text-muted-foreground">No member has an active gold loan.</p>}
        columns={[
          { id: "m", header: "Member", accessor: (r) => r.m.name, cell: (r) => <MemberLink db={db} id={r.m.id} /> },
          { id: "mobile", header: "Mobile", accessor: (r) => r.m.mobile },
          { id: "n", header: "Active loans", align: "right", accessor: (r) => r.ls.length },
          { id: "out", header: "Outstanding", align: "right", accessor: (r) => r.ls.reduce((a, l) => a + outP(l), 0), cell: (r) => inr(r.ls.reduce((a, l) => a + outP(l), 0)) },
          { id: "g", header: "Gold (g)", align: "right", accessor: (r) => r.ls.reduce((a, l) => a + itemsWeight(l.items), 0), cell: (r) => fx(r.ls.reduce((a, l) => a + itemsWeight(l.items), 0), 2) },
          { id: "act", header: "Action", noExport: true, align: "right", cell: (r) => <Button asChild variant="outline" size="sm"><Link href={`/gold/foreclosure/${r.m.id}`}><Lock /> Foreclose loans</Link></Button> },
        ]}
      />
    </>
  );
}

export default withGold(ForeclosureList);
