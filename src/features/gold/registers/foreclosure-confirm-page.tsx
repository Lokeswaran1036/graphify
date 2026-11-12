"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import type { DB } from "@/lib/types";
import { accountOf, memberOf } from "@/lib/engine";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { PageHeader } from "@/components/ui/page";
import { run } from "@/lib/actions";
import { useDB } from "@/lib/store";
import { dshort, dshow, inr, inr2 } from "@/lib/utils";
import { loanById, schemeOf } from "../lib/engine";
import { sumK, withGold } from "./bits";
import { foreclose, repledgedIn, useFclDraft } from "./fcl-lib";

const th = "px-3 py-2.5 font-semibold text-right";
const td = "border-t border-border px-3 py-2 text-right";

function ForeclosureConfirm({ db }: { db: DB }) {
  const { mid } = useParams<{ mid: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const dr = useFclDraft((s) => s.draft);
  const setDraft = useFclDraft((s) => s.set);
  const [busy, setBusy] = React.useState(false);
  const done = React.useRef(false);
  const valid = !!dr && dr.mid === mid;

  React.useEffect(() => {
    if (!valid && !done.current) router.replace(`/gold/foreclosure/${mid}`);
  }, [valid, router, mid]);
  if (!dr || !valid) return <EmptyState title="Nothing to confirm" description="Returning to the loan selection…" />;

  const m = memberOf(db, mid);
  const ac = accountOf(db, dr.accountId);
  const tot = sumK(dr.rows, (r) => r.P + r.I + r.pen + r.fcl);

  const submit = async () => {
    const rep = repledgedIn(db, dr);
    if (rep.length) {
      const ok = await confirm({
        title: "Gold is repledged with the bank", confirmLabel: "Continue",
        description: `${rep.map((l) => l.no).join(", ")} ${rep.length > 1 ? "are" : "is"} currently repledged with the bank. Closing means the gold must be redeemed from the bank. Continue?`,
      });
      if (!ok) return;
    }
    setBusy(true);
    const fc = run(() => useDB.getState().update((d) => foreclose(d, dr)));
    setBusy(false);
    if (!fc) return;
    done.current = true;
    setDraft(null);
    router.push(`/gold/fcl-receipt/${fc.id}`);
  };

  return (
    <>
      <PageHeader backHref={`/gold/foreclosure/${mid}`} title="Confirm multi-loan foreclosure" description={`${m?.name ?? "—"} · ${m?.code ?? ""} · Closure date ${dshow(dr.date)}`} />
      <Card className="mb-4">
        <CardHeader title={`Foreclosure breakdown — ${dr.rows.length} loan(s) selected`} />
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="tabular w-full min-w-[720px] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className={`${th} text-left`}>Loan</th>
                  <th className={`${th} text-left`}>Scheme / date</th>
                  <th className={th}>Principal</th><th className={th}>Interest</th><th className={th}>Penalty</th><th className={th}>FCL charge</th><th className={th}>Total payable</th>
                </tr>
              </thead>
              <tbody>
                {dr.rows.map((r) => {
                  const l = loanById(db, r.loanId);
                  return (
                    <tr key={r.loanId}>
                      <td className="border-t border-border px-3 py-2 font-semibold">{l?.no}</td>
                      <td className="border-t border-border px-3 py-2">{l ? schemeOf(db, l)?.name ?? "—" : "—"}<div className="text-xs text-muted-foreground">{dshort(l?.date)}</div></td>
                      <td className={td}>{inr2(r.P)}</td><td className={td}>{inr2(r.I)}</td><td className={td}>{inr2(r.pen)}</td><td className={td}>{r.fcl ? inr2(r.fcl) : "—"}</td>
                      <td className={`${td} font-semibold text-danger`}>{inr2(r.P + r.I + r.pen + r.fcl)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-muted/60 font-semibold">
                <tr>
                  <td className="px-3 py-2.5" colSpan={2}>Totals</td>
                  <td className={td}>{inr2(sumK(dr.rows, "P"))}</td><td className={td}>{inr2(sumK(dr.rows, "I"))}</td><td className={td}>{inr2(sumK(dr.rows, "pen"))}</td><td className={td}>{inr2(sumK(dr.rows, "fcl"))}</td><td className={td}>{inr2(tot)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="Payment summary" />
          <CardContent>
            <KV label="Payment mode">{dr.mode}</KV>
            {dr.ref && <KV label="Reference">{dr.ref}</KV>}
            <KV label="Account">{ac?.name ?? "—"}</KV>
            <KV className="mt-1 border-t border-border pt-3 text-base" label="Grand total to collect"><span className="text-danger">{inr2(tot)}</span></KV>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Final confirmation" />
          <CardContent className="space-y-3">
            <Alert tone="danger" title="Final warning">
              Clicking Foreclose now will permanently close {dr.rows.length} loan(s), post payment entries for {inr(tot)} and update all balances and ledger accounts. This cannot be undone without an Admin revert.
            </Alert>
            <Button variant="destructive" className="w-full" loading={busy} onClick={submit}><Lock /> Foreclose now — {inr(tot)}</Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default withGold(ForeclosureConfirm);
