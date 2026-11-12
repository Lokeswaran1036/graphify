"use client";

import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { memberName } from "@/lib/engine";
import { inr } from "@/lib/utils";
import { activeG, outP } from "../lib/engine";
import { useGoldDB } from "../lib/use-gold";
import { GoldLoading } from "./shared";

export function PayPickerPage() {
  const db = useGoldDB();
  const router = useRouter();
  if (!db) return <GoldLoading />;
  const ls = activeG(db);
  return (
    <>
      <PageHeader title="Collect payment" description="Pick the gold loan to collect against." />
      <Card>
        <CardHeader eyebrow="Loan" title="Select gold loan" />
        <CardContent>
          {ls.length === 0 ? <EmptyState title="No active gold loans" /> : (
            <Field label="Active loan" className="max-w-xl">
              <Select value="" placeholder="Select active loan" onValueChange={(v) => v && router.push(`/gold/loans/${v}/pay`)} options={ls.map((l) => ({ value: l.id, label: `${l.no} — ${memberName(db, l.memberId)} — outstanding ${inr(outP(l))}` }))} />
            </Field>
          )}
        </CardContent>
      </Card>
    </>
  );
}
