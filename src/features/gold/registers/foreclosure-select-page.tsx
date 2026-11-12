"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import type { DB } from "@/lib/types";
import { memberOf } from "@/lib/engine";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { dshort, inr, num } from "@/lib/utils";
import { MODES, accountsFor, activeG, dues, lastTxDate, schemeOf, totalLoanAmt } from "../lib/engine";
import { withGold } from "./bits";
import { buildFclDraft, initialFclState, useFclDraft, type FclInput } from "./fcl-lib";

const FIELD_LABEL = { I: "Interest", pen: "Penalty", fcl: "FCL charge" } as const;
const th = "px-3 py-2.5 font-semibold";
const td = "border-t border-border px-3 py-2";

function ForeclosureSelect({ db }: { db: DB }) {
  const { mid } = useParams<{ mid: string }>();
  const router = useRouter();
  const draft = useFclDraft((s) => s.draft);
  const setDraft = useFclDraft((s) => s.set);
  const m = memberOf(db, mid);
  const loans = React.useMemo(() => activeG(db).filter((l) => l.memberId === mid), [db, mid]);
  const keep = draft && draft.mid === mid ? draft : null;
  const lastTx = loans.map((l) => lastTxDate(db, l)).sort().pop() ?? "";

  const [date, setDate] = React.useState(keep?.date ?? db.businessDate);
  const [mode, setMode] = React.useState(keep?.mode ?? "Cash");
  const [accountId, setAccountId] = React.useState(keep?.accountId ?? "");
  const [ref, setRef] = React.useState(keep?.ref ?? "");
  const [remarks, setRemarks] = React.useState(keep?.remarks ?? "");
  const [st, setSt] = React.useState<FclInput>(() => initialFclState(db, mid, keep?.date ?? db.businessDate, keep));

  const onDate = (v: string) => {
    setDate(v);
    if (!v) return;
    const next = initialFclState(db, mid, v);
    setSt((old) => Object.fromEntries(Object.entries(next).map(([id, s]) => [id, { ...s, on: old[id]?.on ?? false }])));
  };
  const patch = (id: string, p: Partial<FclInput[string]>) => setSt((o) => ({ ...o, [id]: { ...o[id], ...p } }));
  const setAll = (on: boolean) => setSt((o) => Object.fromEntries(Object.entries(o).map(([id, s]) => [id, { ...s, on }])));

  const back = <Button asChild variant="outline"><Link href="/gold/foreclosure">Back to foreclosure</Link></Button>;
  if (!m) return <EmptyState title="Member not found" action={back} />;
  if (!loans.length) return <EmptyState title={`${m.name} has no active gold loans`} action={back} />;

  const calc = loans.map((l) => ({ l, d: dues(db, l, date || db.businessDate), s: st[l.id] })).filter((x) => x.s);
  const chosen = calc.filter((x) => x.s.on);
  const rowTotal = (x: (typeof calc)[number]) => x.d.P + num(x.s.I) + num(x.s.pen) + num(x.s.fcl);
  const grand = chosen.reduce((a, x) => a + rowTotal(x), 0);

  const preview = () => {
    try {
      setDraft(buildFclDraft(db, mid, { date, mode, accountId, ref, remarks }, st));
      router.push(`/gold/foreclosure/${mid}/confirm`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Check the selection");
    }
  };

  return (
    <>
      <PageHeader backHref="/gold/foreclosure" title="Multi-loan foreclosure" description={`${m.name} · ${m.code} · ${m.mobile}`} />
      <Alert tone="warning" className="mb-4">
        Waiver support: interest, penalty and FCL charge are editable. Reduce a value to zero to waive it fully. Principal is always collected in full, and totals update as you type.
      </Alert>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-w-0">
          <CardHeader
            title="Select loans to foreclose"
            actions={
              <>
                <Button variant="outline" size="sm" onClick={() => setAll(true)}>Select all</Button>
                <Button variant="outline" size="sm" onClick={() => setAll(false)}>Clear</Button>
              </>
            }
          />
          <CardContent>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="tabular w-full min-w-[820px] text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-left"><span className="sr-only">Select</span></th>
                    <th className={`${th} text-left`}>Loan</th>
                    <th className={`${th} text-left`}>Scheme</th>
                    <th className={`${th} text-right`}>Disbursed</th>
                    <th className={`${th} text-right`}>Principal</th>
                    <th className={`${th} text-right`}>Interest</th>
                    <th className={`${th} text-right`}>Penalty</th>
                    <th className={`${th} text-right`}>FCL charge</th>
                    <th className={`${th} text-right`}>Total payable</th>
                  </tr>
                </thead>
                <tbody>
                  {calc.map((x) => (
                    <tr key={x.l.id} className={x.s.on ? "bg-primary-soft/50" : undefined}>
                      <td className={td}><Checkbox checked={x.s.on} onCheckedChange={(c) => patch(x.l.id, { on: c === true })} aria-label={`Select ${x.l.no}`} /></td>
                      <td className={td}><b>{x.l.no}</b><div className="text-xs text-muted-foreground">{dshort(x.l.date)} → {dshort(x.l.due)}</div></td>
                      <td className={td}>{schemeOf(db, x.l)?.name ?? "—"}</td>
                      <td className={`${td} text-right`}>{inr(totalLoanAmt(x.l))}</td>
                      <td className={`${td} text-right font-semibold`}>{inr(x.d.P)}</td>
                      {(["I", "pen", "fcl"] as const).map((k) => (
                        <td key={k} className={`${td} text-right`}>
                          <Input
                            type="number" min={0} max={{ I: x.d.I, pen: x.d.pen, fcl: x.d.fcl }[k]} step={1} value={x.s[k]}
                            onChange={(e) => patch(x.l.id, { [k]: e.target.value })}
                            className="ml-auto h-8 w-24 text-right" aria-label={`${FIELD_LABEL[k]} for ${x.l.no}`}
                          />
                        </td>
                      ))}
                      <td className={`${td} text-right font-semibold`}>{inr(rowTotal(x))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Selected loans <b className="tabular ml-1 text-sm text-foreground">{chosen.length}</b>
                {chosen.length === loans.length && <Badge tone="info" className="ml-2">All</Badge>}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Grand total payable <b className="tabular ml-1 text-base text-danger">{inr(grand)}</b></span>
              <Button variant="destructive" className="ml-auto" onClick={preview}>Preview &amp; confirm <ArrowRight /></Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Payment details" />
          <CardContent className="space-y-3">
            <Field label="Closure date" required><Input type="date" value={date} min={lastTx} max={db.businessDate} onChange={(e) => onDate(e.target.value)} /></Field>
            <Field label="Payment mode" required>
              <Select value={mode} onValueChange={(v) => { setMode(v); setAccountId(""); }} options={MODES.map((x) => ({ value: x, label: x }))} />
            </Field>
            {mode !== "Cash" && <Field label="Transaction / cheque reference"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / Cheque No." /></Field>}
            <Field label="Cash / bank account"><Select value={accountId} onValueChange={setAccountId} placeholder="Auto select" options={accountsFor(db, mode).map((a) => ({ value: a.id, label: a.name }))} /></Field>
            <Field label="Remarks (optional)"><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Full settlement — loan closed" /></Field>
            <Alert tone="danger">
              <span className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><span><b>This action is irreversible.</b> All selected loans will be permanently closed and the outstanding balances zeroed. Ensure the payment is collected before confirming.</span></span>
            </Alert>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default withGold(ForeclosureSelect);
