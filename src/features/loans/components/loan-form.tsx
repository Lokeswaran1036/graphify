"use client";

import { backDateFloor } from "@/lib/domain/policy-rules";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus, Scale, Send, X, Zap } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { FREQ, memberOf } from "@/lib/engine";
import {
  MAX_FOIR, PAYMENT_MODES, PURPOSES, accountKindsFor, calcFull, createLoanDirect, createLoanRequest, defaultFirstEmi, draftPricing, feePct, findDuplicateLoan, schemeConfig,
  monthlyFactor, updateLoanRequest, validateLoanTerms, type IssueField, type LoanCategory, type LoanDraft, type LoanIssue, type LoanRequest, type ProductConfig,
} from "@/lib/domain/loan-requests";
import { cn, inr, inr2, num } from "@/lib/utils";
import { Alert } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Checkbox, Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { BalanceHint, ChoiceCards, MemberHistory, PreviewPanel, ProductSummary, SplitEditor, Verifications } from "./loan-form-parts";
import { SchedulePreview } from "./schedule-preview";
import { accountOptions, branchOptions, groupOptions, memberOptions, rateLabel, staffOptions } from "../lib/options";

const FREQ_OPTIONS = [{ value: "Weekly", label: "Weekly" }, { value: "Fortnightly", label: "Fortnightly" }, { value: "Monthly", label: "Monthly" }];
const emptySplit = () => ({ mode: "Cash", accountId: "", amount: "", ref: "" });
const FIELD_ID: Partial<Record<IssueField, string>> = { pct: "f-pf", general: "f-memberId" };

function initialDraft(editing: LoanRequest | undefined, defaults: { branchId: string; today: string; memberId: string; groupId: string; category?: LoanCategory }): LoanDraft {
  const g = defaults.groupId;
  if (!editing) {
    return {
      category: defaults.category ?? "", bizName: "", monthlyIncome: "", otherEmi: "",
      memberId: defaults.memberId, branchId: defaults.branchId, type: g ? "Group" : "Individual", groupId: g, purpose: defaults.category === "Business" ? "Business expansion" : defaults.category === "Personal" ? "Personal needs" : PURPOSES[0], agentId: "", setup: "Predefined",
      productId: "", schemeId: "", propOffered: "", savingsEmi: "", coIds: [], loanDate: defaults.today, disbDate: defaults.today, firstEmi: "", amount: "", rate: "",
      method: "Flat", freq: "Weekly", tenure: "", model: "Standard", mor: 0, pf: 0, ins: 0, doc: 0, gst: 0, pre: 0, lock: 0, sched: null, payMode: "Cash", accountId: "",
      ref: "", remarks: "", useSplit: false, splits: [],
    };
  }
  const e = editing;
  return {
    category: e.category ?? "", bizName: e.bizName ?? "", monthlyIncome: e.monthlyIncome ?? "", otherEmi: e.otherEmi ?? "",
    memberId: e.memberId, branchId: e.branchId, type: e.type === "Group" ? "Group" : "Individual", groupId: e.groupId, purpose: e.purpose, agentId: e.agentId,
    setup: e.productId ? "Predefined" : "Custom", productId: e.productId, schemeId: e.schemeId ?? "", propOffered: e.propOffered ?? "", savingsEmi: e.savingsEmi || "",
    coIds: [...(e.coIds ?? [])], loanDate: e.loanDate, disbDate: e.disbDate, firstEmi: e.firstEmi, amount: e.amount, rate: e.rate, method: e.method, freq: e.freq,
    tenure: e.tenure, model: e.model, mor: e.mor ?? 0, pf: e.pfPct, ins: e.insPct, doc: e.docPct ?? 0, gst: e.gstPct, pre: e.preclosePct ?? 0, lock: e.lockIn ?? 0,
    sched: e.customSched ? e.schedule.map((s, i) => ({ offset: i, principal: s.principal, interest: s.interest })) : null,
    payMode: e.payMode ?? "Cash", accountId: e.accountId, ref: e.ref ?? "", remarks: e.remarks ?? "", useSplit: !!e.splits?.length,
    splits: (e.splits ?? []).map((s) => ({ ...s })),
  };
}

/** New MFI loan (request or direct disbursement) and edit-terms form. */
export function LoanForm({ editing }: { editing?: LoanRequest }) {
  const db = useData();
  const router = useRouter();
  const params = useSearchParams();
  const confirm = useConfirm();
  const qMember = params.get("m") ?? "";
  const qGroup = params.get("g") ?? "";
  const qCat: LoanCategory = params.get("cat") === "Personal" ? "Personal" : params.get("cat") === "Business" ? "Business" : "";
  const [f, setF] = React.useState<LoanDraft>(() => {
    const d0 = initialDraft(editing, {
      branchId: db.branches[0]?.id ?? "", today: db.businessDate, memberId: db.members.some((m) => m.id === qMember) ? qMember : "",
      groupId: db.groups.some((g) => g.id === qGroup) ? qGroup : "", category: qCat,
    });
    // a Personal / Business loan starts from its own product
    const p = !editing && qCat ? (db.products.find((x) => x.category === qCat) as ProductConfig | undefined) : undefined;
    return p ? { ...d0, productId: p.id, amount: p.amount, rate: p.rate, freq: p.freq, tenure: p.tenure, pf: p.pf, ins: p.ins, gst: p.gst, doc: p.docPct || 0, method: p.method, model: p.model } : d0;
  });
  const [approval, setApproval] = React.useState(editing ? true : !!db.policy.requireApproval || db.policy.loanApproval !== false);
  const [memberQuery, setMemberQuery] = React.useState("");
  const [issue, setIssue] = React.useState<LoanIssue | null>(null);
  const [busy, setBusy] = React.useState(false);

  const patch = (p: Partial<LoanDraft>) => setF((s) => ({ ...s, ...p }));
  const clearTerms = { sched: null, firstEmi: "" } as const;
  const firstEmi = f.firstEmi || defaultFirstEmi(f.disbDate, f.freq, f.mor);
  const draft: LoanDraft = { ...f, firstEmi };
  const quote = React.useMemo(() => calcFull(db, draftPricing({ ...f, firstEmi: f.firstEmi || defaultFirstEmi(f.disbDate, f.freq, f.mor) })), [db, f]);
  const amount = num(f.amount);
  const member = memberOf(db, f.memberId);
  const err = (k: IssueField) => (issue?.field === k ? issue.message : undefined);
  const scheme = f.setup === "Custom" ? db.schemes.find((s) => s.id === f.schemeId) : undefined;
  const schemeCfg = scheme ? schemeConfig(db, scheme) : undefined;
  const product = f.setup === "Predefined" ? (db.products.find((p) => p.id === f.productId) as ProductConfig | undefined) : undefined;
  const accountKinds = accountKindsFor(f.payMode);

  const applyProduct = (id: string) => {
    const p = db.products.find((x) => x.id === id) as ProductConfig | undefined;
    if (!p) return patch({ productId: "" });
    patch({
      productId: id, amount: p.amount, rate: p.rate, freq: p.freq, tenure: p.tenure, pf: p.pf, ins: p.ins, gst: p.gst, doc: p.docPct || 0, method: p.method, model: p.model,
      pre: p.preFine || 0, lock: p.lockIn || 0, sched: p.sched ? p.sched.map((r) => ({ ...r })) : null, firstEmi: "",
    });
  };
  const applyScheme = (id: string) => {
    const s = db.schemes.find((x) => x.id === id);
    if (!s) return patch({ schemeId: "" });
    const X = schemeConfig(db, s);
    const pc = (v: number) => String(+v.toFixed(2));
    patch({
      schemeId: id, rate: X.rate, freq: X.freq, method: X.calc, mor: X.mor, pf: pc(feePct(X.pfT, X.pf, f.amount)), ins: pc(feePct(X.insT, X.ins, f.amount)),
      doc: pc(feePct(X.docT, X.doc, f.amount)), gst: X.gst, model: X.adv ? "Cut" : "Standard", pre: X.pre, lock: X.lock, tenure: f.tenure === "" ? X.minTen : f.tenure,
      sched: null, firstEmi: "",
    });
  };
  const setApprovalMode = (on: boolean) => {
    setApproval(on);
    useDB.getState().update((d) => { d.policy.loanApproval = on; });
  };

  const checklist: [string, boolean][] = [
    ["Branch picked", !!f.branchId],
    ["Member selected", !!f.memberId],
    ["Field agent assigned", !!f.agentId],
    ["Loan amount and rate", amount > 0 && String(f.rate).trim() !== ""],
    ["Tenure entered", num(f.tenure) > 0],
    ["Dates set", !!f.disbDate && !!firstEmi],
    ["Payment mode", approval || !!f.accountId || (f.useSplit && f.splits.length > 0)],
  ];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const bad = validateLoanTerms(db, draft, { direct: !approval, editingId: editing?.id });
    if (bad) {
      setIssue(bad);
      toast.error(bad.message);
      const el = document.getElementById(FIELD_ID[bad.field] ?? `f-${bad.field}`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.focus({ preventScroll: true });
      return;
    }
    setIssue(null);
    if (!editing && findDuplicateLoan(db, draft)) {
      const ok = await confirm({ title: "Possible duplicate", description: "A loan with the same amount and date already exists for this member. Continue?", confirmLabel: "Continue" });
      if (!ok) return;
    }
    setBusy(true);
    const update = useDB.getState().update;
    if (editing) {
      const done = run(() => update((d) => updateLoanRequest(d, editing.id, draft).id), "Loan request updated");
      if (done) router.push(`/loans/${editing.id}`);
    } else if (approval) {
      const made = run(() => update((d) => { const r = createLoanRequest(d, draft); return { id: r.id, no: r.no }; }));
      if (made) {
        toast.success(`Loan request ${made.no} submitted for approval`);
        router.push(`/loans/${made.id}?submitted=1`);
      }
    } else {
      const made = run(() => update((d) => { const l = createLoanDirect(d, draft); return { id: l.id, no: l.no, net: l.netDisb }; }));
      if (made) {
        toast.success(`Loan ${made.no} disbursed · net ${inr(made.net)}`);
        router.push(`/loans/${made.id}`);
      }
    }
    setBusy(false);
  };

  const submitLabel = approval ? (editing ? "Save changes" : "Submit for approval") : "Disburse loan";
  const showPct = issue?.field === "pct" ? issue.message : undefined;

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        title={editing ? `Edit terms · ${editing.no}` : "New MFI loan"}
        description={editing ? "Change the terms of this pending request before it is approved." : "Set up the borrower, terms and disbursement. The preview updates as you type."}
        backHref={editing ? `/loans/${editing.id}` : "/loans"}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card className={cn(approval ? "border-warning/30 bg-warning-soft/40" : "border-success/30 bg-success-soft/40")}>
            <CardContent className="flex flex-wrap items-center gap-3 pt-4">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", approval ? "bg-warning-soft text-warning" : "bg-success-soft text-success")}>{approval ? <Scale className="size-4" /> : <Zap className="size-4" />}</span>
              <div className="min-w-0 flex-1 text-[13px]">
                {approval ? (
                  <p><b>Approval mode.</b> This creates a pending request: no cash moves now and the account is optional. After approval under <Link href="/loans/approvals" className="font-medium text-primary hover:underline">Approvals</Link>, disburse it from <Link href="/loans/bulk-disburse" className="font-medium text-primary hover:underline">Bulk Disbursement</Link>.</p>
                ) : (
                  <p><b>Direct disbursement.</b> The loan becomes Active immediately and the net amount leaves the selected account.</p>
                )}
              </div>
              {!editing && (
                <label className="flex items-center gap-2 text-[13px] font-medium" title={db.policy.requireApproval ? "Company policy: every loan needs approval before disbursement" : undefined}>
                  <Switch checked={approval || !!db.policy.requireApproval} disabled={!!db.policy.requireApproval} onCheckedChange={setApprovalMode} aria-label="Require approval" /> Require approval
                  {db.policy.requireApproval && <span className="text-xs font-normal text-muted-foreground">(set by policy)</span>}
                </label>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Loan setup" description="Start from a predefined product or build a custom loan." />
            <CardContent className="space-y-4">
              <Field label="Creating loan in branch" required error={err("branchId")}>
                <Select id="f-branchId" value={f.branchId} onValueChange={(v) => patch({ branchId: v })} options={branchOptions(db)} placeholder="Select branch" aria-invalid={!!err("branchId")} />
              </Field>
              <ChoiceCards
                name="Loan setup mode"
                value={f.setup}
                onChange={(v) => patch({ setup: v })}
                options={[{ value: "Predefined", label: "Predefined product", hint: "Rates and fees fill in from the product" }, { value: "Custom", label: "Custom loan", hint: "Enter terms yourself or start from a scheme" }]}
              />
              {f.setup === "Predefined" ? (
                <div className="space-y-3">
                  <Field label="Loan product" hint="Rates and fees auto-fill from the product; you can still edit them." error={err("productId")}>
                    <Select id="f-productId" value={f.productId} onValueChange={applyProduct} placeholder="Select loan product" aria-invalid={!!err("productId")} options={db.products.filter((p) => p.active !== false).map((p) => ({ value: p.id, label: `${p.name} — ${inr(p.amount)}` }))} />
                  </Field>
                  {product && (
                    <ProductSummary
                      items={[
                        ["Loan amount", inr(amount)], ["Tenure", `${f.tenure} ${f.freq.toLowerCase()}`], ["EMI amount", inr(quote.emi)],
                        ["Interest rate", `${rateLabel(f.rate, f.freq)} (${f.method}) = ${num(f.rate).toFixed(2)}% p.a.`], ["Frequency", f.freq],
                        ["Processing fee", `${inr2(quote.pf)} (${num(f.pf).toFixed(0)}%)`], ["Insurance premium", `${inr2(quote.ins)} (${num(f.ins).toFixed(0)}%)`],
                        ["Document charge", `${inr2(quote.doc)} (${num(f.doc).toFixed(0)}%)`], ["GST on fees", quote.gst ? inr2(quote.gst) : "—"], ["Net disbursed", inr2(quote.net)],
                      ]}
                    />
                  )}
                </div>
              ) : (
                <Field
                  label="Loan scheme (optional)"
                  hint={schemeCfg ? `Limits: ${inr(schemeCfg.minAmt)} – ${schemeCfg.maxAmt === "" ? "no limit" : inr(schemeCfg.maxAmt)} · tenure ${schemeCfg.minTen}-${schemeCfg.maxTen} · max ${schemeCfg.maxConc} concurrent loans · eligible: ${schemeCfg.groups}` : "Rates and fees auto-fill from the scheme; you can still edit them."}
                  error={err("schemeId")}
                >
                  <Select id="f-schemeId" value={f.schemeId} onValueChange={applyScheme} placeholder="Select scheme" aria-invalid={!!err("schemeId")} options={db.schemes.filter((s) => schemeConfig(db, s).active !== false).map((s) => ({ value: s.id, label: s.name }))} />
                </Field>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Borrower" />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Loan type"><Input value="MFI Loan" disabled readOnly /></Field>
              <Field label="Lending mode" required>
                <Select id="f-type" value={f.type} onValueChange={(v) => patch({ type: v as LoanDraft["type"], groupId: v === "Group" ? f.groupId : "" })} options={[{ value: "Individual", label: "Individual" }, { value: "Group", label: "Group" }]} />
              </Field>
              <div className="space-y-2 sm:col-span-2">
                <Field label="Primary borrower" required error={err("memberId")}>
                  <Input aria-label="Filter members" placeholder="Type to filter members by name, mobile or code" value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} />
                </Field>
                <div className="flex gap-2">
                  <Select id="f-memberId" aria-label="Primary borrower" value={f.memberId} onValueChange={(v) => patch({ memberId: v })} placeholder="Select member" aria-invalid={!!err("memberId")} options={memberOptions(db, memberQuery, f.memberId)} className="flex-1" />
                  <Button asChild variant="outline"><Link href="/members/new"><Plus /> Add</Link></Button>
                </div>
              </div>
              <Field label="Group" error={err("groupId")} hint={f.type === "Group" ? undefined : "Only for group loans"}>
                <Select id="f-groupId" value={f.groupId} onValueChange={(v) => patch({ groupId: v })} disabled={f.type !== "Group"} placeholder="Select group" aria-invalid={!!err("groupId")} options={groupOptions(db, true)} />
              </Field>
              <div />
              <div className="space-y-2 sm:col-span-2">
                <p className="text-[13px] font-medium">Co-borrowers <span className="font-normal text-muted-foreground">(optional)</span></p>
                {f.coIds.map((id, i) => (
                  <div key={i} className="flex gap-2">
                    <Select aria-label={`Co-borrower ${i + 1}`} value={id} onValueChange={(v) => patch({ coIds: f.coIds.map((x, k) => (k === i ? v : x)) })} placeholder="Select co-borrower" options={memberOptions(db, "", id)} className="flex-1" />
                    <Button variant="ghost" size="icon" aria-label={`Remove co-borrower ${i + 1}`} onClick={() => patch({ coIds: f.coIds.filter((_, k) => k !== i) })}><X /></Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => patch({ coIds: [...f.coIds, ""] })}><Plus /> Add co-borrower</Button>
              </div>
              <Field label="Loan purpose"><Select value={f.purpose} onValueChange={(v) => patch({ purpose: v })} options={PURPOSES.map((p) => ({ value: p, label: p }))} /></Field>
              <Field label="Property offered by"><Select value={f.propOffered} onValueChange={(v) => patch({ propOffered: v })} placeholder="None" options={["Applicant", "Co-Applicant", "Guarantor"].map((p) => ({ value: p, label: p }))} /></Field>
              <Field label="Field agent"><Select id="f-agentId" value={f.agentId} onValueChange={(v) => patch({ agentId: v })} placeholder="Select field agent" options={staffOptions(db)} /></Field>
              <Field label="Savings with EMI" hint="Per-instalment savings collected with every EMI">
                <div className="flex items-center gap-3">
                  <Checkbox aria-label="Collect savings with EMI" checked={f.savingsEmi !== ""} onCheckedChange={(c) => patch({ savingsEmi: c ? 0 : "" })} />
                  <Input type="number" inputMode="decimal" min={0} aria-label="Savings amount per EMI" disabled={f.savingsEmi === ""} value={f.savingsEmi} onChange={(e) => patch({ savingsEmi: e.target.value })} className="tabular" />
                </div>
              </Field>
            </CardContent>
          </Card>

          {member && <MemberHistory db={db} member={member} />}

          {f.category && (
            <Card>
              <CardHeader title={`${f.category} loan: income check`} description="The monthly repayments (this loan plus other EMIs) must stay within half of the monthly income." />
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <Field label={f.category === "Business" ? "Business name" : "Occupation / employer"} required><Input value={f.bizName} onChange={(e) => patch({ bizName: e.target.value })} maxLength={80} /></Field>
                <Field label={f.category === "Business" ? "Monthly business income (₹)" : "Monthly income (₹)"} required><Input type="number" inputMode="decimal" min={0} value={f.monthlyIncome} onChange={(e) => patch({ monthlyIncome: e.target.value })} className="tabular" /></Field>
                <Field label="Other monthly EMIs (₹)" hint="Loans taken elsewhere"><Input type="number" inputMode="decimal" min={0} value={f.otherEmi} onChange={(e) => patch({ otherEmi: e.target.value })} className="tabular" /></Field>
                {num(f.monthlyIncome) > 0 && quote.emi > 0 && (() => {
                  const burden = quote.emi * monthlyFactor(f.freq) + num(f.otherEmi);
                  const share = burden / num(f.monthlyIncome);
                  return <p className={`text-sm sm:col-span-3 ${share > MAX_FOIR ? "text-danger" : "text-success"}`}>Monthly repayments {inr(burden)} = {(share * 100).toFixed(0)}% of income (limit {MAX_FOIR * 100}%)</p>;
                })()}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader title="Loan terms" />
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Loan date" required error={err("loanDate")}><Input id="f-loanDate" type="date" min={editing ? undefined : backDateFloor(db)} value={f.loanDate} onChange={(e) => patch({ loanDate: e.target.value })} /></Field>
                <Field label="Disbursement date" required error={err("disbDate")}><Input id="f-disbDate" type="date" min={editing ? undefined : backDateFloor(db)} value={f.disbDate} onChange={(e) => patch({ disbDate: e.target.value, firstEmi: "" })} aria-invalid={!!err("disbDate")} /></Field>
                <Field label="First EMI date" required hint="Set from the disbursement date and frequency; override if needed" error={err("firstEmi")}>
                  <Input id="f-firstEmi" type="date" value={firstEmi} onChange={(e) => patch({ firstEmi: e.target.value })} aria-invalid={!!err("firstEmi")} />
                </Field>
                <Field label="Loan amount (₹)" required error={err("amount")}>
                  <Input id="f-amount" type="number" inputMode="decimal" min={1} step={1} value={f.amount} onChange={(e) => patch({ amount: e.target.value, sched: null })} className="tabular" aria-invalid={!!err("amount")} />
                </Field>
                <Field label="Interest rate (% p.a.)" required error={err("rate")}>
                  <Input id="f-rate" type="number" inputMode="decimal" min={0} step="any" value={f.rate} onChange={(e) => patch({ rate: e.target.value, sched: null })} className="tabular" aria-invalid={!!err("rate")} />
                </Field>
                <Field label="Calculation method">
                  <Select value={f.method} onValueChange={(v) => patch({ method: v as LoanDraft["method"], sched: null })} options={[{ value: "Flat", label: "Flat rate (Indian MFI)" }, { value: "Reducing", label: "Reducing balance" }]} />
                </Field>
                <Field label="EMI frequency">
                  <Select value={f.freq} onValueChange={(v) => patch({ freq: v as LoanDraft["freq"], ...clearTerms })} options={FREQ_OPTIONS} />
                </Field>
                <Field label={`Number of ${FREQ[f.freq].label}s`} required error={err("tenure")}>
                  <Input id="f-tenure" type="number" inputMode="numeric" min={1} max={600} step={1} value={f.tenure} onChange={(e) => patch({ tenure: e.target.value, sched: null })} className="tabular" aria-invalid={!!err("tenure")} />
                </Field>
                <Field label="Moratorium (months)" error={err("mor")}>
                  <Input id="f-mor" type="number" inputMode="numeric" min={0} value={f.mor} onChange={(e) => patch({ mor: e.target.value, firstEmi: "" })} className="tabular" />
                </Field>
                <Field label="Processing fee (% of loan)"><Input id="f-pf" type="number" inputMode="decimal" min={0} step="any" value={f.pf} onChange={(e) => patch({ pf: e.target.value })} className="tabular" aria-invalid={!!showPct} /></Field>
                <Field label="Insurance premium (% of loan)"><Input type="number" inputMode="decimal" min={0} step="any" value={f.ins} onChange={(e) => patch({ ins: e.target.value })} className="tabular" /></Field>
                <Field label="Document charge (% of loan)"><Input type="number" inputMode="decimal" min={0} step="any" value={f.doc} onChange={(e) => patch({ doc: e.target.value })} className="tabular" /></Field>
                <Field label="GST on fees (%)"><Input type="number" inputMode="decimal" min={0} step="any" value={f.gst} onChange={(e) => patch({ gst: e.target.value })} className="tabular" /></Field>
                <Field label="Pre-closure charge (%)" hint="0 = no charge"><Input type="number" inputMode="decimal" min={0} step="any" value={f.pre} onChange={(e) => patch({ pre: e.target.value })} className="tabular" /></Field>
                <Field label="Lock-in (days)" hint="Charge is waived once the loan is older than this"><Input type="number" inputMode="numeric" min={0} value={f.lock} onChange={(e) => patch({ lock: e.target.value })} className="tabular" /></Field>
              </div>
              {showPct && <p role="alert" className="text-xs text-danger">{showPct}</p>}
              <Field label="Interest collection model">
                <Select
                  value={f.model}
                  onValueChange={(v) => patch({ model: v as LoanDraft["model"], sched: null })}
                  options={[
                    { value: "Standard", label: "Standard: interest collected with each EMI" },
                    { value: "Cut", label: "Cut model: total interest deducted upfront (clean EMIs)" },
                    { value: "Front", label: "Front-loaded EMI: broken-period interest into first EMI" },
                  ]}
                />
              </Field>
              {f.sched && <Alert tone="info">This loan uses the custom repayment schedule of the product. Changing the amount, rate, tenure, method or model switches back to a computed schedule.</Alert>}
            </CardContent>
          </Card>

          <Verifications db={db} member={member} />

          <Card>
            <CardHeader title="Disbursement" description={approval ? "Optional now: the account can also be chosen at disbursement time." : "The net amount is paid from this account."} />
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Payment mode">
                  <Select value={f.payMode} onValueChange={(v) => patch({ payMode: v, accountId: "" })} options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} />
                </Field>
                <Field label={`Cash / bank account${approval ? " (optional)" : ""}`} required={!approval} error={err("accountId")}>
                  <Select id="f-accountId" value={f.accountId} onValueChange={(v) => patch({ accountId: v })} disabled={f.useSplit} placeholder="Select account" aria-invalid={!!err("accountId")} options={accountOptions(db, accountKinds)} />
                </Field>
              </div>
              {!f.useSplit && <BalanceHint db={db} accountId={f.accountId} net={quote.net} />}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Transaction reference"><Input value={f.ref} onChange={(e) => patch({ ref: e.target.value })} /></Field>
                <Field label="Remarks"><Textarea rows={1} value={f.remarks} onChange={(e) => patch({ remarks: e.target.value })} className="min-h-9" /></Field>
              </div>
              <div className="rounded-lg border border-border p-3.5">
                <label className="flex items-center justify-between gap-3 text-[13px] font-medium">
                  Paid from more than one account
                  <Switch
                    checked={f.useSplit}
                    aria-label="Split across accounts"
                    onCheckedChange={(on) => patch({ useSplit: on, splits: on && !f.splits.length ? [emptySplit(), emptySplit()] : f.splits })}
                  />
                </label>
                {f.useSplit && <div className="mt-3"><SplitEditor db={db} lines={f.splits} net={quote.net} onChange={(splits) => patch({ splits })} error={err("splits")} /></div>}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Amortization schedule preview" description={quote.schedule.length ? `${quote.schedule.length} instalments` : undefined} />
            <CardContent>
              {quote.schedule.length ? <SchedulePreview rows={quote.schedule} principal={amount} /> : <p className="rounded-lg border border-dashed border-border py-8 text-center text-[13px] text-muted-foreground">Enter loan terms to preview the schedule.</p>}
            </CardContent>
          </Card>
        </div>

        <PreviewPanel db={db} quote={quote} amount={amount} member={member} checklist={checklist} />
      </div>

      <div className="sticky bottom-3 z-20 mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-[var(--shadow-pop)] backdrop-blur">
        <span className="tabular text-[13px] text-muted-foreground">EMI <b className="text-foreground">{quote.emi ? inr(quote.emi) : "—"}</b></span>
        <span className="tabular text-[13px] text-muted-foreground">Net disbursement <b className={cn(quote.net > 0 ? "text-success" : "text-foreground")}>{inr(quote.net)}</b></span>
        <span className="flex-1" />
        <Button asChild variant="outline"><Link href={editing ? `/loans/${editing.id}` : "/loans"}>Cancel</Link></Button>
        <Button type="submit" loading={busy}><Send /> {submitLabel}</Button>
      </div>
    </form>
  );
}
