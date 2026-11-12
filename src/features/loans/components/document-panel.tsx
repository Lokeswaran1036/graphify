"use client";

import * as React from "react";
import { Printer, X } from "lucide-react";
import type { LoanRequest } from "@/lib/domain/loan-requests";
import { useData } from "@/lib/store";
import { printDocument } from "@/lib/print";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { CheckboxField } from "@/components/ui/form";
import { Segmented } from "@/components/ui/menu";
import { DOC_KEYS, DOC_OPTIONS, PACKET_CSS, documentPacket, type Lang } from "../lib/documents";

/** Pick any of the loan documents (application, agreement, promissory notes, ...) and print them as one packet. */
export function DocumentPanel({ loan, onClose }: { loan: LoanRequest; onClose: () => void }) {
  const db = useData();
  const [keys, setKeys] = React.useState<string[]>([]);
  const [lang, setLang] = React.useState<Lang>("en");
  const toggle = (k: string, on: boolean) => setKeys((s) => (on ? [...s, k] : s.filter((x) => x !== k)));
  const print = (list: string[]) => printDocument(db, `Loan documents — ${loan.no}`, documentPacket(db, loan, DOC_KEYS.filter((k) => list.includes(k)), lang), PACKET_CSS);
  return (
    <Card className="mb-5">
      <CardHeader title={`Print loan documents · ${loan.no}`} actions={<Button variant="ghost" size="icon-sm" aria-label="Close document list" onClick={onClose}><X /></Button>} />
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {DOC_OPTIONS.map((d) => <CheckboxField key={d.key} label={d.title} checked={keys.includes(d.key)} onCheckedChange={(c) => toggle(d.key, c === true)} />)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px] text-muted-foreground">Language</span>
          <Segmented value={lang} onChange={setLang} options={[{ value: "en", label: "English" }, { value: "ta", label: "தமிழ் (Tamil)" }]} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={!keys.length} onClick={() => print(keys)}><Printer /> Open selected</Button>
          <Button size="sm" variant="outline" onClick={() => print(DOC_KEYS)}>Full packet</Button>
          <Button size="sm" variant="ghost" onClick={() => setKeys(DOC_KEYS)}>Select all</Button>
          <Button size="sm" variant="ghost" onClick={() => setKeys([])}>Clear</Button>
          <span className="text-[13px] text-muted-foreground">{keys.length ? `${keys.length} selected` : "Nothing selected"}</span>
        </div>
      </CardContent>
    </Card>
  );
}
