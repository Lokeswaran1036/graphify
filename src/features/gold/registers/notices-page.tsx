"use client";

import * as React from "react";
import { Flag, Printer } from "lucide-react";
import type { DB } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page";
import { dshort, inr } from "@/lib/utils";
import { activeG, dues, gold, loanById } from "../lib/engine";
import type { GoldLoan, GoldNotice } from "../lib/types";
import { LoanLink, MemberLink, memberMobile, withGold } from "./bits";
import { NoticeDialog } from "./notice-dialog";
import { printNotice } from "./print";

function Notices({ db }: { db: DB }) {
  const [target, setTarget] = React.useState<GoldLoan | null>(null);
  const g = gold(db);
  const due = activeG(db).map((l) => ({ l, d: dues(db, l) })).filter((x) => x.d.odDays > -7).sort((a, b) => b.d.odDays - a.d.odDays);
  const lastNotice = (id: string) => g.notices.filter((x) => x.loanId === id).pop();

  return (
    <>
      <PageHeader title="Overdue Notices" description="Loans overdue or falling due within 7 days, and every notice issued so far." />
      <section className="mb-8">
        <h2 className="mb-3 text-[15px] font-semibold">Loans overdue or due within 7 days</h2>
        <DataTable
          name="gold-notice-due" rows={due} getRowId={(r) => r.l.id}
          empty={<p className="px-6 py-12 text-center text-sm text-muted-foreground">No gold loan is overdue or due within 7 days.</p>}
          columns={[
            { id: "loan", header: "Loan No", accessor: (r) => r.l.no, cell: (r) => <LoanLink loan={r.l} /> },
            { id: "member", header: "Member", accessor: (r) => db.members.find((m) => m.id === r.l.memberId)?.name, cell: (r) => <MemberLink db={db} id={r.l.memberId} /> },
            { id: "mobile", header: "Mobile", accessor: (r) => memberMobile(db, r.l.memberId) },
            { id: "due", header: "Due date", accessor: (r) => r.l.due, exportValue: (r) => dshort(r.l.due), cell: (r) => dshort(r.l.due) },
            { id: "od", header: "Overdue days", align: "right", accessor: (r) => r.d.odDays, cell: (r) => (r.d.odDays > 0 ? <b className="text-danger">{r.d.odDays}</b> : <span className="text-muted-foreground">{r.d.odDays}</span>) },
            { id: "total", header: "Total due", align: "right", accessor: (r) => r.d.total, cell: (r) => inr(r.d.total) },
            { id: "last", header: "Last notice", accessor: (r) => { const n = lastNotice(r.l.id); return n ? `${n.type} · ${dshort(n.date)}` : "—"; } },
            { id: "act", header: "Action", noExport: true, align: "right", cell: (r) => <Button variant="outline" size="sm" onClick={() => setTarget(r.l)}><Flag /> Generate notice</Button> },
          ]}
        />
      </section>
      <section>
        <h2 className="mb-3 text-[15px] font-semibold">Notices issued</h2>
        <DataTable<GoldNotice>
          name="gold-notices" searchable={false} rows={g.notices.slice().reverse()} getRowId={(r) => r.id}
          columns={[
            { id: "no", header: "Notice No", accessor: (r) => r.no },
            { id: "date", header: "Date", accessor: (r) => r.date, exportValue: (r) => dshort(r.date), cell: (r) => dshort(r.date) },
            { id: "loan", header: "Loan", accessor: (r) => loanById(db, r.loanId)?.no, cell: (r) => <LoanLink loan={loanById(db, r.loanId)} /> },
            { id: "member", header: "Member", accessor: (r) => db.members.find((m) => m.id === loanById(db, r.loanId)?.memberId)?.name, cell: (r) => <MemberLink db={db} id={loanById(db, r.loanId)?.memberId} /> },
            { id: "type", header: "Type", accessor: (r) => r.type, cell: (r) => <Badge tone={r.type.startsWith("Final") ? "danger" : "warning"}>{r.type}</Badge> },
            { id: "amount", header: "Amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
            { id: "print", header: "Print", noExport: true, align: "right", cell: (r) => <Button variant="ghost" size="icon-sm" aria-label={`Print notice ${r.no}`} onClick={() => printNotice(db, r)}><Printer /></Button> },
          ]}
        />
      </section>
      <NoticeDialog db={db} loan={target} onClose={() => setTarget(null)} />
    </>
  );
}

export default withGold(Notices);
