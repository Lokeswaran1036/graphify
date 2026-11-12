"use client";

import * as React from "react";
import { useData } from "@/lib/store";
import { cn, inr, MONTHS } from "@/lib/utils";
import { Card, CardContent, CardHeader, KV } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader, StatCard } from "@/components/ui/page";
import { forecast } from "./lib";

/** Signed variance, green when positive. */
const Delta = ({ actual, expected }: { actual: number; expected: number }) => {
  const v = actual - expected;
  return <span className={v >= 0 ? "text-success" : "text-danger"}>{v >= 0 ? "+" : ""}{inr(v)}</span>;
};

export function ForecastPage() {
  const db = useData();
  const [f, setF] = React.useState({ y: +db.businessDate.slice(0, 4), m: +db.businessDate.slice(5, 7), br: "" });
  const [yearText, setYearText] = React.useState(String(f.y));
  const P = db.policy;
  const fc = React.useMemo(() => forecast(db, f.y, f.m, f.br), [db, f]);
  const max = Math.max(1, ...fc.history.flatMap((h) => [h.income, h.expense]));

  const setYear = (text: string) => {
    setYearText(text);
    const y = Math.trunc(Number(text));
    if (text.trim() !== "" && y >= 2000 && y <= 2100) setF((s) => ({ ...s, y }));
  };
  const yearBad = yearText.trim() === "" || !(Number(yearText) >= 2000 && Number(yearText) <= 2100);

  return (
    <>
      <PageHeader title="Forecast & Budget vs Actual" description="Expected against actual income and expense for a month, with the 12-month trend." actions={<b className="text-[15px]">{MONTHS[f.m - 1]} {f.y}</b>} />

      <Card className="mb-4">
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-3">
          <Field label="Month"><Select value={f.m} onValueChange={(v) => setF({ ...f, m: +v })} options={MONTHS.map((m, i) => ({ value: i + 1, label: m }))} /></Field>
          <Field label="Year" error={yearBad ? "Enter a year between 2000 and 2100" : undefined}>
            <Input type="number" value={yearText} onChange={(e) => setYear(e.target.value)} aria-invalid={yearBad} />
          </Field>
          <Field label="Branch"><Select value={f.br} onValueChange={(br) => setF({ ...f, br })} placeholder="All branches" options={db.branches.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))} /></Field>
        </CardContent>
      </Card>

      <Grid cols={4} className="mb-4">
        <StatCard label="Expected income" value={inr(fc.expIncome)} sub="scheduled interest for the month" />
        <StatCard label="Actual income" tone="success" value={inr(fc.actIncome)} sub={<><Delta actual={fc.actIncome} expected={fc.expIncome} /> vs expected</>} />
        <StatCard label="Expected expense" value={inr(fc.expExp)} sub="salaries (CTC × attendance ÷ 26)" />
        <StatCard label="Actual expense" value={inr(fc.actExp)} sub={<><Delta actual={fc.expExp} expected={fc.actExp} /> vs expected</>} />
        <StatCard label="Expected net profit" tone={fc.expIncome - fc.expExp < 0 ? "danger" : "default"} value={inr(fc.expIncome - fc.expExp)} />
        <StatCard label="Actual net profit" tone="success" value={inr(fc.actIncome - fc.actExp)} />
        <StatCard label="30-day forecast" value={inr(fc.next30)} sub="collections due next 30 days" />
        <StatCard label="At-risk portfolio" tone="danger" value={inr(fc.atRisk)} sub="30+ days past due" />
      </Grid>

      <Card className="mb-4">
        <CardHeader title="Budget vs actual" />
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <VarianceTable
            title="Income"
            first="Source"
            rows={[
              ["Loan interest & penalty", fc.expInt, fc.actInt],
              [`Fees (processing${P.insurance === "Income" ? ", insurance" : ""}${P.gstFees === "Income" ? ", GST" : ""})`, 0, fc.feeInc],
              ["Other income (vouchers)", 0, fc.vInc],
            ]}
            total={[fc.expIncome, fc.actIncome]}
            income
          />
          <VarianceTable
            title="Expense"
            first="Category"
            rows={[["Staff salaries", fc.expSal, fc.salPaid], ...fc.expenseHeads.filter(([k]) => k !== "Salaries").map(([k, v]): [string, number, number] => [k, 0, v])]}
            total={[fc.expExp, fc.actExp]}
          />
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader title="Staff salary — expected vs paid" description="Expected = CTC × present days ÷ 26 (half days count as 0.5)." />
        <CardContent>
          {fc.staffRows.length === 0 ? (
            <EmptyState title="No active staff" description="There are no active staff for this branch." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="tabular w-full text-sm">
                <thead>
                  <tr className="bg-muted/60 text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 text-left">Staff</th>
                    <th scope="col" className="px-4 py-2.5 text-right">CTC</th>
                    <th scope="col" className="px-4 py-2.5 text-left">Present / working</th>
                    <th scope="col" className="px-4 py-2.5 text-right">Expected</th>
                  </tr>
                </thead>
                <tbody>
                  {fc.staffRows.map((r) => (
                    <tr key={r.staff.id} className="border-t border-border/70">
                      <td className="px-4 py-2.5">{r.staff.name}</td>
                      <td className="px-4 py-2.5 text-right">{inr(r.staff.ctc)}</td>
                      <td className="px-4 py-2.5">{r.present}/26</td>
                      <td className="px-4 py-2.5 text-right">{inr(r.expected)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="min-w-0">
          <CardHeader title="12-month income vs expense" description="Income = interest, penalty and receipt vouchers. Expense = payment vouchers." />
          <CardContent>
            <div className="flex h-44 items-end gap-2 border-b border-border" role="img" aria-label="Bar chart of income and expense for the last 12 months">
              {fc.history.map((h) => (
                <div key={h.key} className="flex h-full flex-1 items-end gap-0.5" title={`${h.key}: income ${inr(h.income)} / expense ${inr(h.expense)}`}>
                  <i className="flex-1 rounded-t bg-success/70" style={{ height: `${(h.income / max) * 100}%` }} />
                  <i className="flex-1 rounded-t bg-danger/60" style={{ height: `${(h.expense / max) * 100}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex gap-2 text-[10px] text-muted-foreground sm:text-xs">
              {fc.history.map((h) => <span key={h.key} className="min-w-0 flex-1 truncate text-center">{MONTHS[+h.key.slice(5) - 1]}</span>)}
            </div>
            <div className="mt-3 flex gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-success/70" /> Income</span>
              <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-danger/60" /> Expense</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Expense breakdown" />
          <CardContent>
            {fc.expenseHeads.length ? fc.expenseHeads.map(([k, v]) => <KV key={k} label={k}>{inr(v)}</KV>) : <EmptyState title="No expenses posted" description="No expense vouchers were posted this month." />}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function VarianceTable({ title, first, rows, total, income }: { title: string; first: string; rows: [string, number, number][]; total: [number, number]; income?: boolean }) {
  // Income variance is actual - expected; expense variance is expected - actual (saving is positive).
  const v = (e: number, a: number) => (income ? <Delta actual={a} expected={e} /> : <Delta actual={e} expected={a} />);
  return (
    <div className="min-w-0">
      <h4 className="mb-2 text-sm font-semibold">{title}</h4>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="tabular w-full text-sm">
          <thead>
            <tr className="bg-muted/60 text-xs font-semibold text-muted-foreground">
              <th scope="col" className="px-4 py-2.5 text-left">{first}</th>
              <th scope="col" className="px-4 py-2.5 text-right">Expected</th>
              <th scope="col" className="px-4 py-2.5 text-right">Actual</th>
              <th scope="col" className="px-4 py-2.5 text-right">Variance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, e, a]) => (
              <tr key={k} className="border-t border-border/70">
                <td className="px-4 py-2.5">{k}</td>
                <td className="px-4 py-2.5 text-right">{inr(e)}</td>
                <td className="px-4 py-2.5 text-right">{inr(a)}</td>
                <td className="px-4 py-2.5 text-right">{v(e, a)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={cn("bg-muted/60 font-semibold")}>
              <td className="border-t border-border px-4 py-2.5">Total</td>
              <td className="border-t border-border px-4 py-2.5 text-right">{inr(total[0])}</td>
              <td className="border-t border-border px-4 py-2.5 text-right">{inr(total[1])}</td>
              <td className="border-t border-border px-4 py-2.5 text-right">{v(total[0], total[1])}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
