"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, FileText, Pencil, Plus, Power, Printer, ShieldCheck, Users } from "lucide-react";
import { useData } from "@/lib/store";
import { branchName, loanStats, loanOf, memberOf } from "@/lib/engine";
import { savBal } from "@/lib/domain/savings";
import { escapeHtml, printDocument } from "@/lib/print";
import { dshort, dshow, inr, inr2, pct } from "@/lib/utils";
import type { Loan, Member, Payment } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/menu";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { Gauge } from "./gauge";
import { IdentityDialog } from "./identity-dialog";
import { RecordNotFound } from "./record-not-found";
import { MemberAvatar } from "./member-avatar";
import { useMemberActions } from "./use-member-actions";
import { memberProfile } from "../lib/members";

const TABS = ["Overview", "Loans", "Payments", "Documents", "Group", "Activity"] as const;

export function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const m = memberOf(db, id);
  if (!m) return <RecordNotFound what="Member" href="/members" />;
  return <MemberDetail m={m} />;
}

function MemberDetail({ m }: { m: Member }) {
  const db = useData();
  const router = useRouter();
  const { toggleActive } = useMemberActions();
  const p = memberProfile(db, m.id);
  const group = db.groups.find((g) => g.memberIds.includes(m.id));
  const [tab, setTab] = React.useState<(typeof TABS)[number]>("Overview");
  const [idOpen, setIdOpen] = React.useState(false);

  const foreclose = () => router.push(p.active.length === 1 ? `/loans/${p.active[0].id}/foreclose` : "/foreclosure");
  const printStatement = () => {
    const rows = p.payments
      .map((r) => `<tr><td>${dshow(r.date)}</td><td>${escapeHtml(r.receipt)}</td><td>${escapeHtml(r.type)}</td><td>${escapeHtml(loanOf(db, r.loanId)?.no)}</td><td class="r">${inr2(r.total)}</td></tr>`)
      .join("");
    printDocument(db, `Statement — ${m.name}`, `<table><tr><th>Date</th><th>Receipt</th><th>Type</th><th>Loan</th><th class="r">Amount</th></tr>${rows}</table>`);
  };

  return (
    <>
      <PageHeader title="Customer 360" backHref="/members" />

      <Card className="mb-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-5 p-5">
          <MemberAvatar member={m} className="size-16 text-xl" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold tracking-tight">{m.name}</h2>
            <p className="text-sm text-muted-foreground">
              {m.code} · {m.mobile} · {branchName(db, m.branchId)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone={m.kyc === "Verified" ? "success" : "warning"}>{m.kyc === "Verified" ? <BadgeCheck className="size-3.5" /> : null} KYC {m.kyc}</Badge>
              {group && <Badge tone="info">{group.type}: {group.name}</Badge>}
              <Badge tone={p.risk.tone} dot>{p.risk.label}</Badge>
              {!m.active && <Badge>Inactive</Badge>}
            </div>
          </div>
          <div className="flex gap-8">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Exposure</p>
              <p className="tabular text-2xl font-semibold">{inr(p.outstanding)}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Overdue</p>
              <p className={`tabular text-2xl font-semibold ${p.overdue ? "text-danger" : ""}`}>{inr(p.overdue)}</p>
              <p className="text-xs text-muted-foreground">{p.dpd} DPD</p>
            </div>
          </div>
        </div>
        <div className="actions-row flex flex-wrap items-center gap-2 border-t border-border bg-muted/40 px-4 py-3 sm:px-5">
          <Button variant="destructive" size="sm" disabled={!p.active.length} onClick={foreclose}>Foreclose loans</Button>
          <Button asChild variant="outline" size="sm"><Link href={`/loans/new?m=${m.id}`}><Plus /> MFI loan</Link></Button>
          <Button variant="outline" size="sm" onClick={printStatement}><Printer /> Statement</Button>
          <Button asChild variant="outline" size="sm"><Link href={`/members/${m.id}/edit`}><Pencil /> Edit</Link></Button>
          <Button variant="outline" size="sm" onClick={() => setIdOpen(true)}><ShieldCheck /> ID & credit</Button>
          <Button variant="outline" size="sm" onClick={() => toggleActive(m)}><Power /> {m.active ? "Mark inactive" : "Activate"}</Button>
          <p className="tabular ml-auto text-xs text-muted-foreground">
            Collected <b className="text-foreground">{inr(p.collected)}</b> · Efficiency <b className="text-foreground">{pct(p.efficiency)}</b>
          </p>
        </div>
      </Card>

      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof TABS)[number])}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t} value={t}>{t}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="Overview"><Overview m={m} p={p} groupName={group?.name} /></TabsContent>
        <TabsContent value="Loans"><LoansTab m={m} loans={p.loans} /></TabsContent>
        <TabsContent value="Payments"><PaymentsTab payments={p.payments} collected={p.collected} efficiency={p.efficiency} /></TabsContent>
        <TabsContent value="Documents"><DocumentsTab m={m} /></TabsContent>
        <TabsContent value="Group"><GroupTab memberId={m.id} /></TabsContent>
        <TabsContent value="Activity"><ActivityTab m={m} /></TabsContent>
      </Tabs>
      {idOpen && <IdentityDialog member={m} onClose={() => setIdOpen(false)} />}
    </>
  );
}

type Profile = ReturnType<typeof memberProfile>;

function Overview({ m, p, groupName }: { m: Member; p: Profile; groupName?: string }) {
  const db = useData();
  const receipts: Column<Payment>[] = [
    { id: "date", header: "Date", accessor: (r) => r.date, cell: (r) => <span className="whitespace-nowrap">{dshort(r.date)}</span> },
    { id: "type", header: "Type", accessor: (r) => r.type },
    { id: "receipt", header: "Receipt", accessor: (r) => r.receipt },
    { id: "amount", header: "Amount", accessor: (r) => r.total, cell: (r) => inr(r.total), align: "right" },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Active loans" value={p.active.length} sub={`of ${p.loans.length} lifetime`} />
        <StatCard label="Outstanding" value={inr(p.outstanding)} sub="across all active loans" />
        <GaugeCard label="On-time %" value={p.onTimePct} text={`${p.onTimePct}%`} caption="EMI repayment" />
        <StatCard label="Average ticket" value={inr(p.avgTicket)} sub="average loan amount" />
        <GaugeCard label="Trust score" value={p.trust} text={`${p.trust}`} caption="out of 100" />
      </div>
      <Grid cols={3}>
        <StatCard label="Savings balance" value={inr(savBal(db, m.id))} sub={groupName ?? "Not in a group"} />
        <StatCard label="Last collection" value={p.lastPayment ? dshow(p.lastPayment.date) : "—"} />
        <StatCard label="Next EMI due" value={p.next ? dshow(p.next.due) : "—"} sub={p.next ? inr(p.next.owed) : undefined} />
      </Grid>
      <Grid cols={2}>
        <Card>
          <CardHeader title="Risk intelligence" actions={<Badge tone={p.risk.tone} dot>{p.risk.label}</Badge>} />
          <CardContent>
            <KV label="Behaviour">{p.dpd > 0 ? "Defaulter" : "Regular"}</KV>
            <KV label="Max DPD"><span className={p.dpd ? "text-danger" : ""}>{p.dpd} days</span></KV>
            <KV label="Overdue amount"><span className={p.overdue ? "text-danger" : ""}>{inr(p.overdue)}</span></KV>
            <KV label="Collection efficiency">{pct(p.efficiency)}</KV>
            <KV label="Total collected">{inr(p.collected)}</KV>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Recent receipts" />
          <CardContent>
            <DataTable compact rows={p.payments.slice(0, 5)} columns={receipts} getRowId={(r) => r.id} empty={<EmptyState title="No receipts yet" />} />
          </CardContent>
        </Card>
      </Grid>
    </div>
  );
}

function GaugeCard({ label, value, text, caption }: { label: string; value: number; text: string; caption: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]">
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 flex justify-center">
        <Gauge value={value} label={text} caption={caption} />
      </div>
    </div>
  );
}

function LoansTab({ m, loans }: { m: Member; loans: Loan[] }) {
  const db = useData();
  const columns: Column<Loan>[] = [
    { id: "no", header: "Loan no", accessor: (l) => l.no, cell: (l) => <Link href={`/loans/${l.id}`} className="whitespace-nowrap font-medium text-primary hover:underline">{l.no}</Link> },
    { id: "date", header: "Disbursed", accessor: (l) => l.disbDate, cell: (l) => dshort(l.disbDate) },
    { id: "amount", header: "Amount", accessor: (l) => l.amount, cell: (l) => inr(l.amount), align: "right" },
    { id: "out", header: "Outstanding", accessor: (l) => loanStats(db, l).out, cell: (l) => inr(loanStats(db, l).out), align: "right" },
    { id: "status", header: "Status", accessor: (l) => l.status, cell: (l) => <StatusBadge status={l.status} /> },
    {
      id: "actions",
      header: "Actions",
      noExport: true,
      align: "right",
      cell: (l) => (
        <div className="flex justify-end gap-1.5">
          <Button asChild variant="outline" size="sm"><Link href={`/loans/${l.id}`}>View</Link></Button>
          {l.status === "Active" && <Button asChild size="sm"><Link href={`/loans/${l.id}/pay`}>Collect</Link></Button>}
        </div>
      ),
    },
  ];
  return (
    <Card>
      <CardHeader title="Loans" actions={<Button asChild size="sm"><Link href={`/loans/new?m=${m.id}`}><Plus /> MFI loan</Link></Button>} />
      <CardContent>
        <DataTable name="member-loans" rows={loans} columns={columns} getRowId={(l) => l.id} empty={<EmptyState title="No loans yet" description="Loans disbursed to this member will be listed here." />} />
      </CardContent>
    </Card>
  );
}

function PaymentsTab({ payments, collected, efficiency }: { payments: Payment[]; collected: number; efficiency: number }) {
  const db = useData();
  const rows = React.useMemo(() => {
    const chrono = [...payments].reverse();
    return chrono.map((p, i) => ({ ...p, run: chrono.slice(0, i + 1).reduce((a, x) => a + x.total, 0) })).reverse();
  }, [payments]);
  const columns: Column<(typeof rows)[number]>[] = [
    { id: "date", header: "Date", accessor: (r) => r.date, cell: (r) => dshort(r.date) },
    { id: "type", header: "Type", accessor: (r) => r.type },
    { id: "loan", header: "Loan", accessor: (r) => loanOf(db, r.loanId)?.no ?? "—" },
    { id: "receipt", header: "Receipt", accessor: (r) => r.receipt },
    { id: "amount", header: "Amount", accessor: (r) => r.total, cell: (r) => inr(r.total), align: "right" },
    { id: "run", header: "Running total", accessor: (r) => r.run, cell: (r) => inr(r.run), align: "right" },
  ];
  return (
    <Card>
      <CardHeader title="Payment history" description={`${payments.length} payments · ${inr(collected)} collected · efficiency ${pct(efficiency)}`} />
      <CardContent>
        <DataTable name="member-payments" rows={rows} columns={columns} getRowId={(r) => r.id} empty={<EmptyState title="No payments yet" />} />
      </CardContent>
    </Card>
  );
}

function DocumentsTab({ m }: { m: Member }) {
  return (
    <Card className="max-w-xl">
      <CardHeader title="Identity documents" actions={<Button asChild variant="outline" size="sm"><Link href={`/members/${m.id}/edit`}><FileText /> Update</Link></Button>} />
      <CardContent>
        <KV label="PAN">{m.pan || "—"}</KV>
        <KV label="Aadhaar">{m.aadhaar || "—"}</KV>
        <KV label="KYC"><StatusBadge status={m.kyc} /></KV>
        {!m.pan && !m.aadhaar && (
          <p className="mt-2 flex items-center gap-2 text-[13px] text-muted-foreground"><ShieldCheck className="size-4" /> No identity document is on file for this member.</p>
        )}
      </CardContent>
    </Card>
  );
}

function GroupTab({ memberId }: { memberId: string }) {
  const db = useData();
  const grp = db.groups.find((g) => g.memberIds.includes(memberId));
  if (!grp)
    return (
      <Card>
        <EmptyState icon={Users} title="Not part of any group" description="Add this member from a group's page." action={<Button asChild variant="outline"><Link href="/groups">Go to groups</Link></Button>} />
      </Card>
    );
  const members = grp.memberIds.map((i) => memberOf(db, i)).filter((x): x is Member => !!x);
  const active = (id: string) => db.loans.filter((l) => l.memberId === id && l.status === "Active");
  const columns: Column<Member>[] = [
    { id: "name", header: "Name", accessor: (r) => r.name, cell: (r) => <Link href={`/members/${r.id}`} className="font-medium text-primary hover:underline">{r.name}</Link> },
    { id: "role", header: "Role", accessor: (r) => (r.id === grp.headId ? "President" : "Member") },
    { id: "loans", header: "Active loans", accessor: (r) => active(r.id).length, align: "right" },
    { id: "out", header: "Outstanding", accessor: (r) => active(r.id).reduce((a, l) => a + loanStats(db, l).out, 0), cell: (r) => inr(active(r.id).reduce((a, l) => a + loanStats(db, l).out, 0)), align: "right" },
  ];
  return (
    <Grid cols={2}>
      <Card>
        <CardHeader title={grp.name} actions={<Badge tone="info">{grp.type}</Badge>} />
        <CardContent>
          <KV label="Group code">{grp.code}</KV>
          <KV label="Formed">{dshow(grp.formed)}</KV>
          <KV label="Meetings">{grp.meetingFreq}{grp.meetingDay ? ` - ${grp.meetingDay}` : ""}</KV>
          <Button asChild variant="outline" size="sm" className="mt-3"><Link href={`/groups/${grp.id}`}>Open group</Link></Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader title="Group members" />
        <CardContent>
          <DataTable compact rows={members} columns={columns} getRowId={(r) => r.id} />
        </CardContent>
      </Card>
    </Grid>
  );
}

function ActivityTab({ m }: { m: Member }) {
  const db = useData();
  const events = [
    ...db.payments.filter((p) => p.memberId === m.id).map((p) => ({ date: p.date, text: `Payment ${p.receipt} · ${inr(p.total)} (${p.type})` })),
    ...db.loans.filter((l) => l.memberId === m.id).map((l) => ({ date: l.disbDate, text: `Loan ${l.no} disbursed · ${inr(l.amount)}` })),
    { date: m.createdAt, text: "Member registered" },
  ].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Card>
      <CardHeader title="Activity" />
      <CardContent>
        {events.map((e, i) => (
          <div key={i} className="flex items-baseline justify-between gap-4 border-b border-border/60 py-2 text-sm last:border-b-0">
            <span className="tabular w-28 shrink-0 text-muted-foreground">{dshow(e.date)}</span>
            <span className="min-w-0 flex-1">{e.text}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
