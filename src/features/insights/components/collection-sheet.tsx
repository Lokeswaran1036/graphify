"use client";

import * as React from "react";
import { Download, FileSpreadsheet, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { activeLoans, branchName, instDone, instOwed, loanStats, memberOf, staffName } from "@/lib/engine";
import { inBranch } from "@/lib/selectors";
import { csvCell, dshow, download, inr } from "@/lib/utils";
import { escapeHtml as esc, printDocument } from "@/lib/print";
import type { DB, Loan, Member, ScheduleRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Segmented } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { sumBy } from "../lib/calc";
import { BranchField, DateField, useNavState } from "./filters";

interface SheetRow {
  l: Loan;
  m: Member;
  dem: ScheduleRow[];
  od: ScheduleRow[];
}
type SheetGroup = [string, SheetRow[]];
type View = "Member" | "Group";

const owed = (a: ScheduleRow[]) => sumBy(a, instOwed);
const part = (a: ScheduleRow[], k: "principal" | "interest") => sumBy(a, (s) => s[k] - (k === "principal" ? s.paidP : s.paidI));

function buildSheet(db: DB, f: { from: string; to: string; br: string; staff: string; od: boolean; incOd: boolean; q: string }): SheetGroup[] {
  const q = f.q.toLowerCase();
  const groups = new Map<string, SheetRow[]>();
  activeLoans(db)
    .filter((l) => inBranch(l, f.br || undefined) && (!f.staff || l.agentId === f.staff))
    .forEach((l) => {
      const m = memberOf(db, l.memberId);
      if (!m) return;
      if (q && ![m.name, m.code, l.no].join(" ").toLowerCase().includes(q)) return;
      const dem = l.schedule.filter((s) => !instDone(s) && s.due >= f.from && s.due <= f.to);
      const od = f.incOd ? l.schedule.filter((s) => !instDone(s) && s.due < f.from) : [];
      if (!dem.length && !od.length) return;
      if (f.od && !od.length) return;
      const k = l.groupId || "_none";
      groups.set(k, [...(groups.get(k) ?? []), { l, m, dem, od }]);
    });
  return [...groups.entries()];
}

export default function CollectionSheetPage() {
  const db = useData();
  const t = db.businessDate;
  const [f, setF, reset] = useNavState("ins.sheet", { from: t, to: t, br: "", staff: "", od: false, incOd: true, q: "", view: "Member" as View });
  const bad = !!f.from && !!f.to && f.to < f.from;
  const data = React.useMemo(() => (bad ? [] : buildSheet(db, f)), [db, f, bad]);
  const all = data.flatMap(([, r]) => r);
  const tot = {
    mem: all.length,
    os: sumBy(all, (r) => loanStats(db, r.l).out),
    dem: sumBy(all, (r) => owed(r.dem)),
    od: sumBy(all, (r) => owed(r.od)),
  };
  const grp = (k: string) => db.groups.find((x) => x.id === k);
  const officer = (k: string, rs: SheetRow[]) => staffName(db, grp(k)?.agentId ?? rs[0].l.agentId);

  const exportRows = () => {
    const rows: (string | number)[][] = [["Center", "Member", "Code", "Loan", "Demand", "Overdue"]];
    data.forEach(([k, rs]) => rs.forEach((r) => rows.push([grp(k)?.name ?? "Individual", r.m.name, r.m.code, r.l.no, owed(r.dem), owed(r.od)])));
    return rows;
  };
  const exportFile = (kind: "csv" | "xls") => {
    if (!data.length) return toast.warning("Nothing to export — adjust the filters first");
    const rows = exportRows();
    if (kind === "csv") download("collection-sheet.csv", rows.map((r) => r.map(csvCell).join(",")).join("\n"));
    else download("collection-sheet.xls", `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`, "application/vnd.ms-excel");
  };

  const print = () => {
    if (!data.length) return toast.warning("Nothing to print — adjust the filters first");
    const summary = `<table><tr><th>Centers · members</th><th class="r">Loan O/S</th><th class="r">Demand</th><th class="r">Overdue (P+I)</th><th class="r">Pending balance</th></tr><tr><td>${data.length} · ${tot.mem}</td><td class="r">${inr(tot.os)}</td><td class="r">${inr(tot.dem)}</td><td class="r">${inr(tot.od)}</td><td class="r">${inr(tot.dem + tot.od)}</td></tr></table>`;
    const body =
      f.view === "Group"
        ? `${summary}<table><tr><th>Center / group</th><th>Field officer</th><th>Members</th><th class="r">Loan O/S</th><th class="r">Demand</th><th class="r">Overdue</th><th class="r">Pending</th></tr>${data
            .map(([k, rs]) => {
              const d = sumBy(rs, (r) => owed(r.dem)), o = sumBy(rs, (r) => owed(r.od));
              return `<tr><td>${esc(grp(k)?.name ?? "Individual loans")}<br>${esc(grp(k)?.code ?? "")}</td><td>${esc(officer(k, rs))}</td><td>${rs.length}</td><td class="r">${inr(sumBy(rs, (r) => loanStats(db, r.l).out))}</td><td class="r">${inr(d)}</td><td class="r">${inr(o)}</td><td class="r">${inr(d + o)}</td></tr>`;
            })
            .join("")}<tr><th colspan="2">TOTAL · ${data.length} center(s)</th><th>${tot.mem}</th><th class="r">${inr(tot.os)}</th><th class="r">${inr(tot.dem)}</th><th class="r">${inr(tot.od)}</th><th class="r">${inr(tot.dem + tot.od)}</th></tr></table>`
        : summary +
          data
            .map(([k, rs]) => {
              const g = grp(k);
              return `<div style="page-break-inside:avoid;margin-top:14px"><h3 style="text-align:center">COLLECTION SHEET — ${esc(dshow(f.to).toUpperCase())}</h3><div>Center <b>${esc(g?.name ?? "Individual loans")}</b> · Code <b>${esc(g?.code ?? "—")}</b> · Field officer <b>${esc(officer(k, rs))}</b> · Branch ${esc(branchName(db, rs[0].l.branchId))}${g ? ` · Meeting ${esc(g.meetingTime + " · " + g.meetingDay)}` : ""}</div><table><tr><th>SF</th><th>Member · code · loan</th><th>EMI due/total</th><th class="r">Loan O/S</th><th class="r">Prin</th><th class="r">Int</th><th class="r">Demand</th><th class="r">Overdue</th><th class="r">Pending</th><th>Collected / remarks</th></tr>${rs
                .map((r, i) => {
                  const s = loanStats(db, r.l), dp = part(r.dem, "principal"), di = part(r.dem, "interest"), od = owed(r.od);
                  return `<tr><td>${i + 1}</td><td>${esc(r.m.name)}<br>${esc(r.m.code)} · ${esc(r.l.no)}</td><td>${s.paidCnt}/${s.total}</td><td class="r">${inr(s.out)}</td><td class="r">${inr(dp)}</td><td class="r">${inr(di)}</td><td class="r">${inr(dp + di)}</td><td class="r">${od ? inr(od) : "—"}</td><td class="r">${inr(dp + di + od)}</td><td style="width:140px"></td></tr>`;
                })
                .join("")}<tr><th colspan="3">GROUP TOTAL · ${rs.length} member(s)</th><th class="r">${inr(sumBy(rs, (r) => loanStats(db, r.l).out))}</th><th colspan="2"></th><th class="r">${inr(sumBy(rs, (r) => owed(r.dem)))}</th><th class="r">${inr(sumBy(rs, (r) => owed(r.od)))}</th><th class="r">${inr(sumBy(rs, (r) => owed(r.dem) + owed(r.od)))}</th><th></th></tr></table><p style="margin-top:30px">Field officer signature ________ &nbsp; Center leader ________ &nbsp; Branch manager ________</p></div>`;
            })
            .join("");
    printDocument(db, `Collection Sheet — ${dshow(f.to)}`, body);
  };

  return (
    <>
      <PageHeader
        title="Collection sheet"
        description="Centre-wise collection sheet for the field. Print in landscape A4 or export to Excel."
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline"><Download /> Export</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => exportFile("xls")}><FileSpreadsheet className="size-4" /> Excel</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => exportFile("csv")}>CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button onClick={print}><Printer /> Print</Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="space-y-4 pt-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <DateField label="From" value={f.from} onChange={(v) => setF({ from: v })} />
            <DateField label="To" value={f.to} onChange={(v) => setF({ to: v })} />
            <BranchField value={f.br} onChange={(v) => setF({ br: v })} placeholder="All" />
            <Field label="Staff">
              <Select value={f.staff} onValueChange={(v) => setF({ staff: v })} placeholder="All staff" options={db.staff.map((s) => ({ value: s.id, label: s.name }))} aria-label="Staff" />
            </Field>
          </div>
          {bad && <p role="alert" className="text-sm text-danger">The end date is before the start date.</p>}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <CheckboxField label="Overdue only" checked={f.od} onCheckedChange={(v) => setF({ od: v === true })} />
            <CheckboxField label="Include overdue" checked={f.incOd} onCheckedChange={(v) => setF({ incOd: v === true })} />
            <Segmented<View> value={f.view} onChange={(v) => setF({ view: v })} options={[{ value: "Member", label: "Member-wise" }, { value: "Group", label: "Group summary" }]} />
            <div className="relative ml-auto w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={f.q} onChange={(e) => setF({ q: e.target.value })} placeholder="Search member / code / loan…" className="pl-9" aria-label="Search" />
            </div>
            <Button variant="ghost" size="sm" onClick={() => reset()}>Reset</Button>
          </div>
        </CardContent>
      </Card>

      {!data.length ? (
        <Card><EmptyState title="No active loans found for the selected criteria" description="Widen the date range, include overdue instalments, or clear the branch / staff filter." /></Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-[#0f2a5c] text-white md:grid-cols-5">
            {[
              ["Centers · members", `${data.length} · ${tot.mem}`],
              ["Loan O/S", inr(tot.os)],
              ["Demand", inr(tot.dem)],
              ["Overdue (P+I)", inr(tot.od)],
              ["Pending balance", inr(tot.dem + tot.od)],
            ].map(([k, v]) => (
              <div key={k} className="bg-[#0f2a5c] px-5 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider opacity-70">{k}</p>
                <p className="tabular mt-1 text-xl font-semibold">{v}</p>
              </div>
            ))}
          </div>

          {f.view === "Group" ? (
            <Card>
              <div className="overflow-x-auto">
                <table className="tabular w-full text-sm">
                  <thead>
                    <tr className="text-xs font-semibold text-muted-foreground">
                      <Th>Center / group</Th><Th>Field officer</Th><Th c>Members</Th><Th r>Loan O/S</Th><Th r>Demand</Th><Th r>Overdue</Th><Th r>Pending</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map(([k, rs]) => {
                      const d = sumBy(rs, (r) => owed(r.dem)), o = sumBy(rs, (r) => owed(r.od));
                      return (
                        <tr key={k} className="hover:bg-primary-soft/40">
                          <Td><b>{grp(k)?.name ?? "Individual loans"}</b><p className="text-xs text-muted-foreground">{grp(k)?.code}</p></Td>
                          <Td>{officer(k, rs)}</Td>
                          <Td c>{rs.length}</Td>
                          <Td r>{inr(sumBy(rs, (r) => loanStats(db, r.l).out))}</Td>
                          <Td r>{inr(d)}</Td>
                          <Td r><span className="text-danger">{inr(o)}</span></Td>
                          <Td r><b>{inr(d + o)}</b></Td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/60 font-semibold">
                      <Td colSpan={2}>TOTAL · {data.length} center(s)</Td><Td c>{tot.mem}</Td><Td r>{inr(tot.os)}</Td><Td r>{inr(tot.dem)}</Td><Td r>{inr(tot.od)}</Td><Td r>{inr(tot.dem + tot.od)}</Td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {data.map(([k, rs]) => {
                const g = grp(k);
                return (
                  <Card key={k}>
                    <div className="px-5 pt-4 text-center">
                      <h3 className="text-[15px] font-semibold">{db.company.name}</h3>
                      <p className="text-[13px] text-muted-foreground">{branchName(db, rs[0].l.branchId)}</p>
                      <p className="text-sm font-semibold">COLLECTION SHEET — {dshow(f.to).toUpperCase()}</p>
                    </div>
                    <dl className="grid grid-cols-2 gap-3 px-5 py-3 text-[13px] md:grid-cols-4">
                      <Meta label="Center" value={g?.name ?? "Individual loans"} />
                      <Meta label="Code" value={g?.code ?? "—"} />
                      <Meta label="Field officer" value={officer(k, rs)} />
                      <Meta label="Meeting" value={g ? `${g.meetingTime} · ${g.meetingDay}` : "—"} />
                    </dl>
                    <div className="overflow-x-auto border-t border-border">
                      <table className="tabular w-full text-sm">
                        <thead>
                          <tr className="text-xs font-semibold text-muted-foreground">
                            <Th>SF</Th><Th>Member · code · loan</Th><Th>EMI due/total</Th><Th r>Loan O/S</Th><Th r>Prin</Th><Th r>Int</Th><Th r>Today&apos;s demand</Th><Th r>Overdue</Th><Th r>Pending</Th><Th>Collected / remarks</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {rs.map((r, i) => {
                            const s = loanStats(db, r.l), dp = part(r.dem, "principal"), di = part(r.dem, "interest"), od = owed(r.od);
                            return (
                              <tr key={r.l.id} className="hover:bg-primary-soft/40">
                                <Td>{i + 1}</Td>
                                <Td><b>{r.m.name}</b><p className="text-xs text-muted-foreground">{r.m.code} · {r.l.no}</p></Td>
                                <Td>{s.paidCnt}/{s.total}</Td>
                                <Td r>{inr(s.out)}</Td>
                                <Td r>{inr(dp)}</Td>
                                <Td r>{inr(di)}</Td>
                                <Td r><b>{inr(dp + di)}</b></Td>
                                <Td r><span className="text-danger">{od ? inr(od) : "—"}</span></Td>
                                <Td r><b>{inr(dp + di + od)}</b></Td>
                                <Td className="w-36"> </Td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-muted/60 font-semibold">
                            <Td colSpan={3}>GROUP TOTAL · {rs.length} member(s)</Td>
                            <Td r>{inr(sumBy(rs, (r) => loanStats(db, r.l).out))}</Td>
                            <Td colSpan={2}> </Td>
                            <Td r>{inr(sumBy(rs, (r) => owed(r.dem)))}</Td>
                            <Td r>{inr(sumBy(rs, (r) => owed(r.od)))}</Td>
                            <Td r>{inr(sumBy(rs, (r) => owed(r.dem) + owed(r.od)))}</Td>
                            <Td> </Td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
const al = (r?: boolean, c?: boolean) => (r ? "text-right" : c ? "text-center" : "text-left");
function Th({ children, r, c }: { children: React.ReactNode; r?: boolean; c?: boolean }) {
  return <th scope="col" className={`whitespace-nowrap border-b border-border bg-muted/60 px-4 py-2.5 ${al(r, c)}`}>{children}</th>;
}
function Td({ children, r, c, colSpan, className }: { children?: React.ReactNode; r?: boolean; c?: boolean; colSpan?: number; className?: string }) {
  return <td colSpan={colSpan} className={`border-b border-border/70 px-4 py-2.5 align-middle ${al(r, c)} ${className ?? ""}`}>{children}</td>;
}
