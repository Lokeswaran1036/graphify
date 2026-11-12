"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRightLeft, BadgeCheck, CalendarPlus, FileText, Pencil, Plus, ShieldAlert, UserMinus, UserPlus, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { loanStats, memberName, memberOf, staffName } from "@/lib/engine";
import { groupLoans, memberGroupOutstanding, roleOf, savBal } from "@/lib/domain/savings";
import { escapeHtml, printDocument } from "@/lib/print";
import { useData, useDB } from "@/lib/store";
import { dshow, inr, inr2 } from "@/lib/utils";
import type { Group, GroupMeeting, Loan, Member } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader, StatCard } from "@/components/ui/page";
import { TransferDialog, VerifyKycDialog } from "./group-member-dialogs";
import { MeetingScheduleDialog } from "./meeting-schedule-dialog";
import { PassbookDialog } from "./passbook-dialog";
import { RecordMeetingDialog } from "./record-meeting-dialog";
import { RecordNotFound } from "./record-not-found";
import { memberRemoveBlocker, removeMemberFromGroup } from "../lib/groups";

export function GroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const g = useData().groups.find((x) => x.id === id);
  return g ? <GroupDetail g={g} /> : <RecordNotFound what="Group" href="/groups" />;
}

type Dialogs = "schedule" | "meeting" | "kyc" | "transfer" | null;

function GroupDetail({ g }: { g: Group }) {
  const db = useData();
  const confirm = useConfirm();
  const [dialog, setDialog] = React.useState<Dialogs>(null);
  const [passbookOf, setPassbookOf] = React.useState<Member | null>(null);

  const members = g.memberIds.map((id) => memberOf(db, id)).filter((m): m is Member => !!m);
  const loans = groupLoans(db, g);
  const active = loans.filter((l) => l.status === "Active");
  const kycDone = members.length > 0 && members.every((m) => m.kyc === "Verified");
  const totalSavings = members.reduce((a, m) => a + savBal(db, m.id, g.id), 0);
  const outstanding = active.reduce((a, l) => a + loanStats(db, l).out, 0);
  const meetings = [...(g.meetings ?? [])].sort((a, b) => b.date.localeCompare(a.date));

  const openTransfer = () => {
    if (!members.some((m) => m.id !== g.headId)) return void toast.warning("No transferable members (the head cannot be transferred)");
    if (!db.groups.some((x) => x.id !== g.id && x.status === "Active")) return void toast.warning("No other active group to transfer to");
    setDialog("transfer");
  };

  const remove = async (m: Member) => {
    const why = memberRemoveBlocker(db, g, m.id);
    if (why) return void toast.error(why);
    if (!(await confirm({ title: `Remove ${m.name} from ${g.name}?`, confirmLabel: "Remove", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => {
      removeMemberFromGroup(d, g.id, m.id);
      return true;
    }), "Member removed");
  };

  const printLoanDocuments = () => {
    const rows = loans
      .map((l) => `<tr><td>${escapeHtml(l.no)}</td><td>${escapeHtml(memberName(db, l.memberId))}</td><td>${dshow(l.disbDate)}</td><td class="r">${inr2(l.amount)}</td><td class="r">${inr2(l.emi)}</td><td class="r">${inr2(loanStats(db, l).out)}</td><td>${escapeHtml(l.status)}</td></tr>`)
      .join("");
    printDocument(
      db,
      `Loan Documents — ${g.name}`,
      `<p>Group <b>${escapeHtml(g.name)}</b> (${escapeHtml(g.code)}) · ${escapeHtml(g.type)} · Formed ${dshow(g.formed)}</p><table><tr><th>Loan no</th><th>Member</th><th>Date</th><th class="r">Amount</th><th class="r">EMI</th><th class="r">Outstanding</th><th>Status</th></tr>${rows}</table><p style="margin-top:50px">President ________ &nbsp; Field officer ________ &nbsp; Branch manager ________</p>`,
    );
  };

  const memberCols: Column<Member>[] = [
    { id: "code", header: "#", accessor: (m) => m.code.slice(-5) },
    { id: "name", header: "Name", accessor: (m) => m.name, cell: (m) => <Link href={`/members/${m.id}`} className="font-medium text-primary hover:underline">{m.name}</Link> },
    { id: "role", header: "Role", accessor: (m) => roleOf(g, m.id), cell: (m) => <Badge tone={m.id === g.headId ? "primary" : "neutral"}>{roleOf(g, m.id)}</Badge> },
    { id: "savings", header: "Savings", accessor: (m) => savBal(db, m.id, g.id), cell: (m) => inr(savBal(db, m.id, g.id)), align: "right" },
    { id: "out", header: "Outstanding", accessor: (m) => memberGroupOutstanding(db, g, m.id), cell: (m) => inr(memberGroupOutstanding(db, g, m.id)), align: "right" },
    {
      id: "actions",
      header: "Actions",
      noExport: true,
      align: "right",
      cell: (m) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setPassbookOf(m)}><WalletCards /> Passbook</Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.name}`} onClick={() => void remove(m)}><UserMinus /></Button>
        </div>
      ),
    },
  ];

  const loanCols: Column<Loan>[] = [
    { id: "no", header: "Loan no", accessor: (l) => l.no, cell: (l) => <Link href={`/loans/${l.id}`} className="whitespace-nowrap font-medium text-primary hover:underline">{l.no}</Link> },
    { id: "member", header: "Member", accessor: (l) => memberName(db, l.memberId) },
    { id: "amount", header: "Amount", accessor: (l) => l.amount, cell: (l) => inr(l.amount), align: "right" },
    { id: "out", header: "Outstanding", accessor: (l) => loanStats(db, l).out, cell: (l) => inr(loanStats(db, l).out), align: "right" },
    { id: "status", header: "Status", accessor: (l) => l.status, cell: (l) => <StatusBadge status={l.status} /> },
  ];

  const meetingCols: Column<GroupMeeting>[] = [
    { id: "date", header: "Date", accessor: (m) => m.date, cell: (m) => dshow(m.date) },
    { id: "status", header: "Status", accessor: (m) => m.status, cell: (m) => <StatusBadge status={m.status} /> },
    { id: "att", header: "Attendance", accessor: (m) => `${m.present}/${m.total}` },
    { id: "savings", header: "Savings", accessor: (m) => m.savings, cell: (m) => inr(m.savings), align: "right" },
    { id: "emi", header: "EMI", accessor: (m) => m.emi, cell: (m) => inr(m.emi), align: "right" },
    { id: "notes", header: "Notes", accessor: (m) => m.notes ?? "" },
  ];

  return (
    <>
      <PageHeader
        title={g.name}
        backHref="/groups"
        description={`${g.code} · ${g.meetingFreq} meetings`}
        meta={<><Badge>{g.type}</Badge><StatusBadge status={g.status} /></>}
        actions={
          <>
            <Button variant="outline" onClick={printLoanDocuments}><FileText /> Loan documents</Button>
            <Button asChild variant="outline"><Link href={`/groups/${g.id}/edit`}><Pencil /> Edit</Link></Button>
            <Button variant="outline" onClick={openTransfer}><ArrowRightLeft /> Transfer</Button>
            <Button variant="outline" onClick={() => setDialog("kyc")}><BadgeCheck /> Verify KYC</Button>
            <Button variant="outline" onClick={() => setDialog("schedule")}><CalendarPlus /> Schedule</Button>
            <Button onClick={() => setDialog("meeting")}><Plus /> Record meeting</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Members" value={members.length} />
        <StatCard label="Total savings" value={inr(totalSavings)} />
        <StatCard label="Active loans" value={active.length} />
        <StatCard label="Outstanding" value={inr(outstanding)} />
        <StatCard label="KYC status" value={kycDone ? "Verified" : "Pending"} tone={kycDone ? "success" : "warning"} />
      </div>

      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 text-sm">
          <span>Field agent: <b>{staffName(db, g.agentId)}</b></span>
          <span>Formation: <b>{dshow(g.formed)}</b></span>
          <span>Meeting: <b>{g.meetingFreq}{g.meetingDay ? ` - ${g.meetingDay}` : ""}{g.meetingTime ? ` ${g.meetingTime}` : ""}</b></span>
          {g.venue && <span>Venue: <b>{g.venue}</b></span>}
          {g.cgtDone ? (
            <Badge tone="success">CGT/GRT done</Badge>
          ) : (
            <span className="flex items-center gap-2">
              <Badge tone="warning"><ShieldAlert className="size-3.5" /> CGT/GRT pending</Badge>
              <Link href="/cgt/schedule" className="text-[13px] text-primary hover:underline">Schedule</Link>
            </span>
          )}
        </CardContent>
      </Card>

      <div className="mb-4 space-y-4">
        <Card>
          <CardHeader title="Members" actions={<Button asChild size="sm"><Link href={`/groups/${g.id}/addmember`}><UserPlus /> Add</Link></Button>} />
          <CardContent>
            <DataTable
              name="group-members"
              rows={members}
              columns={memberCols}
              getRowId={(m) => m.id}
              searchable={false}
              exportable={false}
              empty={<EmptyState icon={UserPlus} title="No members" description="Add members to this group." />}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Group loans" actions={<Button asChild size="sm"><Link href={`/loans/new?g=${g.id}`}><Plus /> Loan</Link></Button>} />
          <CardContent>
            <DataTable
              name="group-loans"
              rows={loans}
              columns={loanCols}
              getRowId={(l) => l.id}
              searchable={false}
              exportable={false}
              empty={<EmptyState title="No group loans" description={g.cgtDone || !db.policy.cgt ? "Loans disbursed through this group will be listed here." : "Group loans unlock once the group passes GRT."} />}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent meetings" actions={<Button size="sm" onClick={() => setDialog("meeting")}><Plus /> Record meeting</Button>} />
        <CardContent>
          <DataTable
            compact
            rows={meetings}
            columns={meetingCols}
            getRowId={(m) => m.id}
            empty={<EmptyState icon={CalendarPlus} title="No meetings recorded" description="Record a meeting to collect EMIs and savings from members." />}
          />
        </CardContent>
      </Card>

      <MeetingScheduleDialog group={dialog === "schedule" ? g : null} onClose={() => setDialog(null)} />
      <RecordMeetingDialog group={g} open={dialog === "meeting"} onClose={() => setDialog(null)} />
      <VerifyKycDialog group={g} open={dialog === "kyc"} onClose={() => setDialog(null)} />
      <TransferDialog group={g} open={dialog === "transfer"} onClose={() => setDialog(null)} />
      <PassbookDialog group={g} member={passbookOf} onClose={() => setPassbookOf(null)} />
    </>
  );
}
