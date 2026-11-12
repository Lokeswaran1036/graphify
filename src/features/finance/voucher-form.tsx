"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus, X } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { inr2, num } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { accountLabel, activeAccounts, postVoucher } from "./lib";

interface Line {
  key: number;
  head: string;
  amount: string;
  narr: string;
}

export function VoucherForm({ kind }: { kind: "receipt" | "payment" }) {
  const db = useData();
  const router = useRouter();
  const rcpt = kind === "receipt";
  const heads = db.heads.filter((h) => (rcpt ? h[2] !== "Expense" : h[2] !== "Income"));
  const [date, setDate] = React.useState(db.businessDate);
  const [accountId, setAccountId] = React.useState("");
  const [narration, setNarration] = React.useState("");
  const [lines, setLines] = React.useState<Line[]>([{ key: 1, head: "", amount: "", narr: "" }]);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const nextKey = React.useRef(2);

  const total = lines.reduce((a, l) => a + num(l.amount), 0);
  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const remove = (key: number) => (lines.length > 1 ? setLines((ls) => ls.filter((l) => l.key !== key)) : toast.warning("A voucher needs at least one line"));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = submitForm(() => useDB.getState().update((d) => postVoucher(d, kind, { date, accountId, narration, lines })), setErrors);
    if (v) {
      toast.success(`Voucher ${v.no} posted · ${inr2(v.total)}`);
      router.push("/vouchers");
    }
  };

  const label = rcpt ? "Receipt" : "Payment";
  return (
    <>
      <PageHeader title={`${label} Voucher`} description={rcpt ? "Record money received into a cash or bank account." : "Record money paid out of a cash or bank account."} backHref="/vouchers" />
      <form onSubmit={submit} noValidate>
        <Card>
          <CardContent className="space-y-5 pt-5">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Voucher date" required error={errors.date}>
                <Input type="date" value={date} max={db.businessDate} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} />
              </Field>
              <Field label="Cash / bank account" required error={errors.accountId}>
                <Select value={accountId} onValueChange={setAccountId} placeholder="— Select account —" aria-invalid={!!errors.accountId} options={activeAccounts(db).map((a) => ({ value: a.id, label: accountLabel(a) }))} />
              </Field>
            </div>
            <Field label="Narration" error={errors.narration}>
              <Textarea rows={2} value={narration} onChange={(e) => setNarration(e.target.value)} placeholder="Description of transaction" aria-invalid={!!errors.narration} />
            </Field>

            <div>
              <div className="mb-2 flex flex-wrap items-baseline gap-2">
                <h3 className="text-sm font-semibold">{rcpt ? "Income / source lines" : "Expense lines"}</h3>
                <span className="text-xs text-muted-foreground">{rcpt ? "What brought the money in" : "Where the money went"}</span>
              </div>
              <div className="space-y-2">
                {lines.map((l, i) => (
                  <div key={l.key} className="grid gap-2 md:grid-cols-[minmax(0,2fr)_150px_minmax(0,2fr)_auto]">
                    <Select value={l.head} onValueChange={(v) => patch(l.key, { head: v })} placeholder="-- Select account head --" aria-label={`Line ${i + 1} account head`} options={heads.map((h) => ({ value: h[0], label: `${h[0]} · ${h[1]}` }))} />
                    <Input type="number" min="0.01" step="0.01" value={l.amount} onChange={(e) => patch(l.key, { amount: e.target.value })} placeholder="Amount" aria-label={`Line ${i + 1} amount`} />
                    <Input value={l.narr} onChange={(e) => patch(l.key, { narr: e.target.value })} placeholder="Line narration" aria-label={`Line ${i + 1} narration`} />
                    <Button type="button" variant="ghost" size="icon" onClick={() => remove(l.key)} aria-label={`Remove line ${i + 1}`}><X /></Button>
                  </div>
                ))}
              </div>
              {errors.lines && <p role="alert" className="mt-2 text-xs text-danger">{errors.lines}</p>}
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setLines((ls) => [...ls, { key: nextKey.current++, head: "", amount: "", narr: "" }])}>
                <Plus /> Add line
              </Button>
            </div>

            <div className="flex w-full max-w-xs items-center justify-between rounded-xl bg-primary-soft px-4 py-3">
              <span className="text-sm text-muted-foreground">Total {rcpt ? "received" : "paid"}</span>
              <b className="tabular text-lg" data-testid="voucher-total">{inr2(total)}</b>
            </div>
          </CardContent>
          <CardFooter>
            <Button asChild variant="outline"><Link href="/vouchers">Cancel</Link></Button>
            <Button type="submit"><Check /> Post voucher</Button>
          </CardFooter>
        </Card>
      </form>
    </>
  );
}
