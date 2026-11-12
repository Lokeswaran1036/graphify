"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Download, FileCheck2, Landmark } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { acctBal, accountOf, branchName, memberName, memberOf } from "@/lib/engine";
import {
  BULK_MODES, bulkDisburse, isKycVerified, planBulkDisbursement, requestsOf, type BulkPlan, type LoanRequest,
} from "@/lib/domain/loan-requests";
import { csvCell, dshort, dshow, download, inr, inr2 } from "@/lib/utils";
import { escapeHtml } from "@/lib/print";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { KycSheet } from "../components/kyc-sheet";
import { SchedulePreview } from "../components/schedule-preview";
import { branchOptions, staffOptions } from "../lib/options";

type ExportKind = "neft" | "fedone" | "sib" | "payee";
const EXPORTS: { kind: ExportKind; label: string }[] = [
  { kind: "neft", label: "NEFT file (Excel)" }, { kind: "fedone", label: "FedOne file" }, { kind: "sib", label: "SIB NEFT file" }, { kind: "payee", label: "SIB payee file" },
];

export function BulkDisbursePage() {
  const db = useData();
  const params = useSearchParams();
  const filters = (db.nav?.bf ?? {}) as { br?: string; ag?: string };
  // a loan opened from its detail page starts selected (when its member's KYC is verified)
  const [selected, setSelected] = React.useState<Set<string>>(() => {
    const r = requestsOf(db).find((x) => x.id === params.get("l") && x.status === "Approved");
    return new Set(r && isKycVerified(memberOf(db, r.memberId)) ? [r.id] : []);
  });
  const [ref, setRef] = React.useState("");
  const [mode, setMode] = React.useState("NEFT");
  const [accountId, setAccountId] = React.useState("");
  const [plan, setPlan] = React.useState<BulkPlan | null>(null);
  const [previewing, setPreviewing] = React.useState<LoanRequest | null>(null);
  const [kycFor, setKycFor] = React.useState<LoanRequest | null>(null);
  const [message, setMessage] = React.useState("");

  const approved = requestsOf(db).filter((r) => r.status === "Approved");
  const rows = approved.filter((r) => (!filters.br || r.branchId === filters.br) && (!filters.ag || r.agentId === filters.ag));
  const verified = (r: LoanRequest) => isKycVerified(memberOf(db, r.memberId));
  const chosen = rows.filter((r) => selected.has(r.id));

  const setFilter = (p: { br?: string; ag?: string }) => useDB.getState().update((d) => { (d.nav ??= {}).bf = { ...filters, ...p }; });
  const toggle = (id: string, on: boolean) => setSelected((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  const eligible = rows.filter(verified);
  const allOn = eligible.length > 0 && eligible.every((r) => selected.has(r.id));
  const toggleAll = (on: boolean) => setSelected(on ? new Set(eligible.map((r) => r.id)) : new Set());
  const account = accountOf(db, accountId);

  const review = () => {
    try {
      setPlan(planBulkDisbursement(db, chosen.map((r) => r.id), { accountId, mode, ref }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not prepare the disbursement");
    }
  };
  const confirm = () => {
    const done = run(() => useDB.getState().update((d) => { const p = bulkDisburse(d, chosen.map((r) => r.id), { accountId, mode, ref }); return { count: p.items.length, cash: p.cashOut, batch: p.batchRef }; }));
    if (!done) return;
    const from = account ? account.name : [...new Set(plan?.items.flatMap((x) => x.lines.map((l) => accountOf(db, l.accountId)?.name)) ?? [])].join(", ");
    const msg = `Disbursed ${done.count} loan(s) (batch ${done.batch}) totalling ${inr(done.cash)} from ${from}.`;
    toast.success(msg);
    setMessage(msg);
    setSelected(new Set());
    setPlan(null);
  };

  const exportFile = (kind: ExportKind) => {
    if (!chosen.length) return toast.error("Select at least one loan to export");
    const head = { neft: ["Beneficiary Name", "Account No", "IFSC", "Amount", "Remarks"], fedone: ["Sl", "Beneficiary", "Account", "IFSC", "Amount", "Narration"], sib: ["Payee Name", "Payee Account", "IFSC", "Amount", "Reference"], payee: ["Payee Name", "Mobile", "Loan No", "Amount"] }[kind];
    const body = chosen.map((r, i) => {
      const m = memberOf(db, r.memberId);
      const name = m?.name ?? "";
      return { neft: [name, "", "", r.netDisb, r.no], fedone: [i + 1, name, "", "", r.netDisb, r.no], sib: [name, "", "", r.netDisb, r.no], payee: [name, m?.mobile ?? "", r.no, r.netDisb] }[kind];
    });
    const all = [head, ...body];
    if (kind === "neft") download(`neft-${db.businessDate}.xls`, `<table>${all.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</table>`, "application/vnd.ms-excel");
    else download(`${kind}-${db.businessDate}.csv`, all.map((r) => r.map(csvCell).join(",")).join("\n"));
    toast.success(`Exported ${chosen.length} payee(s)`);
  };

  const columns: Column<LoanRequest>[] = [
    {
      id: "sel", header: <Checkbox aria-label="Select all verified loans" checked={allOn} disabled={!eligible.length} onCheckedChange={(c) => toggleAll(c === true)} />, noExport: true, sortable: false,
      cell: (r) => <Checkbox aria-label={`Select ${r.no}`} checked={selected.has(r.id)} disabled={!verified(r)} onCheckedChange={(c) => toggle(r.id, c === true)} />,
    },
    { id: "no", header: "Loan no", accessor: (r) => r.no, cell: (r) => <Link href={`/loans/${r.id}`} className="font-medium text-primary hover:underline">{r.no}</Link> },
    { id: "date", header: "Date", accessor: (r) => r.createdOn ?? r.disbDate, cell: (r) => dshort(r.createdOn ?? r.disbDate) },
    { id: "member", header: "Member", accessor: (r) => memberName(db, r.memberId) },
    {
      id: "kyc", header: "KYC", accessor: (r) => (verified(r) ? "Verified" : "Not verified"),
      cell: (r) => <Badge tone={verified(r) ? "success" : "danger"} dot>{verified(r) ? "Verified" : "Not verified"}</Badge>,
    },
    { id: "review", header: "", noExport: true, sortable: false, cell: (r) => <Button size="sm" variant="outline" onClick={() => setKycFor(r)}><FileCheck2 /> Review KYC</Button> },
    { id: "mobile", header: "Mobile", accessor: (r) => memberOf(db, r.memberId)?.mobile ?? "" },
    { id: "branch", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
    { id: "amount", header: "Loan amount", align: "right", accessor: (r) => r.amount, cell: (r) => inr(r.amount) },
    { id: "net", header: "Net disbursed", align: "right", accessor: (r) => r.netDisb, cell: (r) => <b className="text-success">{inr(r.netDisb)}</b> },
    { id: "pv", header: "", noExport: true, sortable: false, cell: (r) => <Button size="sm" variant="ghost" onClick={() => setPreviewing(r)}>Preview</Button> },
  ];

  const chosenNet = chosen.reduce((a, r) => a + r.netDisb, 0);
  return (
    <>
      <PageHeader title="Bulk disbursement" description="Release cash for approved loans in one batch. Only members with verified KYC can be selected." />
      {message && <Alert tone="success" className="mb-5" title="Disbursement complete">{message}</Alert>}

      <Grid cols={4} className="mb-5">
        <StatCard label="Approved loans awaiting cash" tone="primary" value={rows.length} />
        <StatCard label="Total to disburse" tone="primary" value={inr(rows.reduce((a, r) => a + r.netDisb, 0))} />
        <StatCard label="Selected" value={chosen.length} sub={inr(chosenNet)} />
      </Grid>

      <Card className="mb-5">
        <CardHeader title="Filter pending loans" />
        <CardContent className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field label="Branch"><Select value={filters.br ?? ""} onValueChange={(br) => setFilter({ br })} placeholder="All branches" options={branchOptions(db)} /></Field>
          <Field label="Field staff"><Select value={filters.ag ?? ""} onValueChange={(ag) => setFilter({ ag })} placeholder="All staff" options={staffOptions(db)} /></Field>
          <div className="col-span-2 flex items-end lg:col-span-1"><Button variant="ghost" onClick={() => setFilter({ br: "", ag: "" })}>Clear filters</Button></div>
        </CardContent>
      </Card>

      <Card className="mb-5">
        <CardContent className="space-y-3 pt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_140px_1.2fr_auto_auto]">
            <Field label="Batch reference"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Auto-generated if left blank" /></Field>
            <Field label="Payment mode"><Select value={mode} onValueChange={setMode} options={BULK_MODES.map((m) => ({ value: m, label: m }))} /></Field>
            <Field label="Disburse from (cash / bank account)"><Select value={accountId} onValueChange={setAccountId} placeholder="As per each loan" options={db.accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: `${a.name} (${a.kind})` }))} /></Field>
            <div className="flex items-end"><Button onClick={review} disabled={!chosen.length}><Landmark /> Confirm disbursement</Button></div>
            <div className="flex items-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline"><Download /> Export payees</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">{EXPORTS.map((x) => <DropdownMenuItem key={x.kind} onSelect={() => exportFile(x.kind)}>{x.label}</DropdownMenuItem>)}</DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {account && <p className="tabular text-xs font-medium text-success">{account.name}: {inr2(acctBal(db, account.id))} available</p>}
          <p className="text-xs text-warning">Loans whose member KYC is not verified cannot be selected or disbursed. Use Review KYC on a row to validate identity and documents before releasing cash.</p>
        </CardContent>
      </Card>

      <DataTable
        name="bulk-disbursement"
        columns={columns}
        rows={rows}
        getRowId={(r) => r.id}
        rowClassName={(r) => (verified(r) ? undefined : "bg-warning-soft/40")}
        empty={<EmptyState icon={CheckCircle2} title="No approved loans waiting" description="Approve loan requests first; they will be listed here for disbursement." action={<Button asChild variant="outline"><Link href="/loans/approvals">Open approvals</Link></Button>} />}
      />

      <Dialog open={!!plan} onOpenChange={(o) => !o && setPlan(null)}>
        <DialogContent size="sm">
          {plan && (
            <>
              <DialogHeader>
                <DialogTitle>Bulk disbursement</DialogTitle>
                <DialogDescription>The cash leaves the account below and this cannot be undone.</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <KV label="Loans">{plan.items.length}</KV>
                <KV label="Sanctioned">{inr(plan.sanctioned)}</KV>
                <KV label="Cash out">{inr(plan.cashOut)}</KV>
                <KV label="From account">{account ? `${account.name} (${account.kind})` : "As per each loan"}</KV>
                <KV label="Payment mode">{mode}</KV>
                <KV label="Batch reference">{plan.batchRef}</KV>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setPlan(null)}>Cancel</Button>
                <Button variant="destructive" onClick={confirm}>Disburse all</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!previewing} onOpenChange={(o) => !o && setPreviewing(null)}>
        <DialogContent size="lg">
          {previewing && (
            <>
              <DialogHeader><DialogTitle>Loan preview · {previewing.no}</DialogTitle><DialogDescription>First eight instalments of the schedule.</DialogDescription></DialogHeader>
              <DialogBody className="space-y-4">
                <div className="grid gap-x-8 sm:grid-cols-2">
                  <KV label="Member">{memberName(db, previewing.memberId)}</KV>
                  <KV label="Mobile">{memberOf(db, previewing.memberId)?.mobile}</KV>
                  <KV label="Loan amount">{inr2(previewing.amount)}</KV>
                  <KV label="Net disbursed">{inr2(previewing.netDisb)}</KV>
                  <KV label="Rate">{`${previewing.rate.toFixed(2)}% (${previewing.method})`}</KV>
                  <KV label="EMI">{`${inr2(previewing.emi)} × ${previewing.tenure} ${previewing.freq.toLowerCase()}`}</KV>
                  <KV label="First EMI">{dshow(previewing.firstEmi)}</KV>
                  <KV label="Status">{previewing.status}</KV>
                </div>
                <SchedulePreview rows={previewing.schedule.slice(0, 8)} principal={previewing.amount} maxHeight="14rem" />
              </DialogBody>
              <DialogFooter>
                <Button asChild variant="outline"><Link href={`/loans/${previewing.id}`}>Open loan</Link></Button>
                <Button onClick={() => setPreviewing(null)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <KycSheet memberId={kycFor?.memberId ?? null} loanNo={kycFor?.no} onClose={() => setKycFor(null)} />
    </>
  );
}
