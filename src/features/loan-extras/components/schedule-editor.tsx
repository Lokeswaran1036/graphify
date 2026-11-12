"use client";

import * as React from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { inr, inr2, num } from "@/lib/utils";
import { scheduleSums, type ScheduleRowDraft } from "../lib/products";

/** Editable custom EMI schedule: one row per instalment (offset in periods from the first EMI, principal, interest). */
export function ScheduleEditor({ rows, onChange, onGenerate, error }: { rows: ScheduleRowDraft[]; onChange: (r: ScheduleRowDraft[]) => void; onGenerate: () => void; error?: string }) {
  const [fillP, setFillP] = React.useState("");
  const [fillI, setFillI] = React.useState("");
  const patch = (i: number, k: keyof ScheduleRowDraft, v: string) => onChange(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  const fill = (k: "principal" | "interest", v: string) => {
    if (!rows.length) return toast.error("Add rows first");
    if (v === "") return toast.error(k === "principal" ? "Enter a principal amount to apply" : "Enter an interest amount to apply");
    onChange(rows.map((r) => ({ ...r, [k]: String(num(v)) })));
  };
  const sums = scheduleSums(rows);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onGenerate}><Wand2 /> Auto-generate</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { offset: String(rows.length), principal: "0", interest: "0" }])}><Plus /> Row</Button>
      </div>
      <div className="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[1fr_auto_1fr_auto]">
        <Input type="number" min={0} aria-label="Principal for every row" placeholder="Principal for all rows" value={fillP} onChange={(e) => setFillP(e.target.value)} className="tabular" />
        <Button type="button" variant="outline" size="sm" onClick={() => fill("principal", fillP)}>Apply</Button>
        <Input type="number" min={0} aria-label="Interest for every row" placeholder="Interest for all rows" value={fillI} onChange={(e) => setFillI(e.target.value)} className="tabular" />
        <Button type="button" variant="outline" size="sm" onClick={() => fill("interest", fillI)}>Apply</Button>
      </div>
      {rows.length ? (
        <div className="max-h-96 overflow-auto rounded-lg border border-border">
          <table className="tabular w-full text-[13px]">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-2 py-2 text-left font-semibold">#</th>
                <th className="px-2 py-2 text-left font-semibold">Offset</th>
                <th className="px-2 py-2 text-left font-semibold">Principal</th>
                <th className="px-2 py-2 text-left font-semibold">Interest</th>
                <th className="px-2 py-2 text-right font-semibold">EMI</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-border/70">
                  <td className="px-2 py-1.5">{i + 1}</td>
                  {(["offset", "principal", "interest"] as const).map((k) => (
                    <td key={k} className="px-1 py-1">
                      <Input type="number" min={0} step="any" aria-label={`Row ${i + 1} ${k}`} value={r[k]} onChange={(e) => patch(i, k, e.target.value)} className="h-8 w-24 px-2" />
                    </td>
                  ))}
                  <td className="px-2 py-1.5 text-right font-medium">{inr(num(r.principal) + num(r.interest))}</td>
                  <td className="px-1"><Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove row ${i + 1}`} onClick={() => onChange(rows.filter((_, n) => n !== i))}><Trash2 /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border py-6 text-center text-[13px] text-muted-foreground">No custom schedule. Click Auto-generate to build one from the product terms, or leave it empty to compute the schedule automatically.</p>
      )}
      {rows.length > 0 && <p className="text-xs text-muted-foreground">From the schedule: principal {inr2(sums.principal)}, interest {inr2(sums.interest)}.</p>}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
