"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { useConfirm } from "@/components/ui/confirm";
import { acctBal, addPeriod } from "@/lib/engine";
import { useDB } from "@/lib/store";
import { addDays, daysBetween, dshort, inr, inr2, money, num } from "@/lib/utils";
import {
  defaultAccount, disburseLoan, emiSched, gold, productById, productsOf, itemTypes, loanWarnings, outP, PURITIES, purRate, quoteLoan, schemeById, type ItemInput,
} from "../lib/engine";
import { printTicket } from "../lib/docs";
import { useGoldDB } from "../lib/use-gold";
import { AccountPick, GoldLoading, LtvBar, MemberPicker, Panel, PRow } from "./shared";

interface ItemRow extends ItemInput { gross: string; stone: string; pieces: string; hallmark: string; desc: string; photo: string }
const blankItem = (type: string): ItemRow => ({ type, purity: "22", gross: "", stone: "0", pieces: "1", hallmark: "", desc: "", photo: "" });

/** Downscales a chosen photo to a small JPEG data URL. */
function readPhoto(file: File | undefined): Promise<string> {
  return new Promise((resolve) => {
    if (!file) return resolve("");
    if (!file.type.startsWith("image/")) return toast.error("Only image files are allowed"), resolve("");
    if (file.size > 8e6) return toast.error("Image too large (max 8 MB)"), resolve("");
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 420 / Math.max(im.width, im.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.width * k));
        c.height = Math.max(1, Math.round(im.height * k));
        c.getContext("2d")?.drawImage(im, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.6));
      };
      im.onerror = () => (toast.error("Could not read the image"), resolve(""));
      im.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  });
}

export function NewLoanPage() {
  const db = useGoldDB();
  if (!db) return <GoldLoading />;
  return <NewLoanForm />;
}

function NewLoanForm() {
  const db = useGoldDB()!;
  const router = useRouter();
  const confirm = useConfirm();
  const g = gold(db);
  const types = itemTypes(db);
  const pre = useSearchParams().get("m") ?? "";
  const today = db.businessDate;
  const [memberId, setMemberId] = React.useState(db.members.some((m) => m.id === pre) ? pre : "");
  const [items, setItems] = React.useState<ItemRow[]>([blankItem(types[0]?.name ?? "")]);
  const [branchId, setBranchId] = React.useState(db.branches[0].id);
  const [schemeId, setSchemeId] = React.useState("");
  const [productId, setProductId] = React.useState("");
  const [date, setDate] = React.useState(today);
  const [due, setDue] = React.useState(addPeriod(today, "Monthly", 6));
  const [amount, setAmount] = React.useState("");
  const [amtManual, setAmtManual] = React.useState(false);
  const [ltv, setLtv] = React.useState(String(g.settings.defaultLtv));
  const [rate, setRate] = React.useState("12");
  const [pen, setPen] = React.useState("24");
  const [pledge, setPledge] = React.useState(purRate(db, "22").toFixed(2));
  const [pf, setPf] = React.useState("0");
  const [pfManual, setPfManual] = React.useState(false);
  const [staffId, setStaffId] = React.useState(db.staff[0]?.id ?? "");
  const [emiOn, setEmiOn] = React.useState(false);
  const [emiN, setEmiN] = React.useState("");
  const [mode, setMode] = React.useState("Cash");
  const [accountId, setAccountId] = React.useState(defaultAccount(db, "Cash", db.branches[0].id));
  const [ref, setRef] = React.useState("");
  const [witness, setWitness] = React.useState("");
  const [packet, setPacket] = React.useState("");
  const [remarks, setRemarks] = React.useState("");
  const [errs, setErrs] = React.useState<Record<string, string>>({});

  const n = emiOn ? Math.max(0, Math.round(num(emiN))) : 0;
  const q = quoteLoan(db, { items, pledgeRate: pledge, amount, rate, ltv, pf, date, due, emiN: n });
  const emi = emiOn && n && q.amt ? emiSched(q.amt, num(rate), n, date || today) : null;
  const cap = g.settings.maxLtv;
  const member = db.members.find((m) => m.id === memberId);
  const history = g.loans.filter((l) => l.memberId === memberId).sort((a, b) => b.date.localeCompare(a.date));
  const active = history.filter((l) => l.status === "Active");
  const acct = db.accounts.find((a) => a.id === accountId);

  const feeFor = (sc: ReturnType<typeof schemeById>, amt: number) => (sc ? (sc.pfType.startsWith("%") ? money((amt * num(sc.pf)) / 100) : money(sc.pf)) : 0);
  const autoAmount = (l: string, its = items, pr = pledge) => {
    const v = quoteLoan(db, { items: its, pledgeRate: pr, amount: 0, rate, ltv: l, pf, date, due }).val;
    return v && num(l) > 0 ? String(money((v * num(l)) / 100)) : "";
  };
  const upd = (i: number, patch: Partial<ItemRow>) => {
    const next = items.map((x, k) => (k === i ? { ...x, ...patch } : x));
    setItems(next);
    if (!amtManual && schemeId) setAmount(autoAmount(ltv, next));
  };
  const onScheme = (id: string) => {
    setSchemeId(id);
    const sc = schemeById(db, id);
    if (!sc) return;
    setLtv(String(sc.ltv));
    setRate(String(sc.rate));
    setPen(String(sc.penalty));
    const a = autoAmount(String(sc.ltv));
    if (a) setAmount(a);
    setAmtManual(false);
    setPfManual(false);
    setPf(String(feeFor(sc, num(a || amount))));
    if (date) setDue(addDays(date, num(sc.minDays) || 30));
  };
  const product = productId ? productById(db, productId) : undefined;
  const locked = !!product; // a predefined product fixes the scheme, rate, LTV, penalty and tenure
  const netWeight = items.reduce((a, it) => a + Math.max(0, num(it.gross) - num(it.stone)), 0);
  const productCap = product ? Math.min(product.amountPerGram > 0 ? money(product.amountPerGram * netWeight) : Infinity, product.maxAmount > 0 ? product.maxAmount : Infinity) : Infinity;
  const onProduct = (id: string) => {
    setProductId(id);
    const p = productById(db, id);
    if (!p) return;
    onScheme(p.schemeId);
    if (date) setDue(addDays(date, p.tenureDays));
    setEmiOn(false);
  };
  const onAmount = (v: string) => {
    setAmount(v);
    setAmtManual(true);
    if (!pfManual) setPf(String(feeFor(schemeById(db, schemeId), num(v))));
  };
  const onLtv = (v: string) => {
    setLtv(v);
    if (!amtManual) {
      const a = autoAmount(v);
      if (a) {
        setAmount(a);
        if (!pfManual) setPf(String(feeFor(schemeById(db, schemeId), num(a))));
      }
    }
  };
  const onEmiDue = emi ? emi.rows[emi.rows.length - 1].due : due;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!member) er.member = "Select a member (type name / mobile and pick from the list)";
    items.forEach((it, i) => {
      if (!(num(it.gross) > 0)) er[`gross${i}`] = "Gross weight is required";
      else if (num(it.stone) < 0 || num(it.stone) >= num(it.gross)) er[`stone${i}`] = "Must be less than gross weight";
      if (!(num(it.pieces) >= 1)) er[`pieces${i}`] = "At least 1";
    });
    if (!(num(pledge) > 0)) er.pledge = "Gold rate at pledge is required";
    if (!date) er.date = "Loan date is required";
    else if (date > today) er.date = "Loan date cannot be in the future";
    if (!emiOn && (!due || due <= date)) er.due = "Due date must be after the loan date";
    if (!(q.amt > 0)) er.amount = "Enter the loan amount";
    else if (q.amt > q.elig) er.amount = `Exceeds the eligible amount ${inr(q.elig)} (${q.ltv}% LTV)`;
    else if (product && q.amt > productCap) er.amount = `Product limit is ${inr(productCap)} for this gold`;
    if (emiOn && !(n >= 1)) er.emi = "Enter the number of EMIs";
    if (!accountId) er.account = "Cash / Bank Account is required";
    else if (acctBal(db, accountId) < q.amt) er.account = `Insufficient balance: ${inr2(acctBal(db, accountId))} available`;
    setErrs(er);
    if (Object.keys(er).length) return toast.error(Object.values(er)[0]);
    for (const w of loanWarnings(db, { amount: q.amt, goldValue: q.val, days: daysBetween(date, emiOn ? onEmiDue : due), schemeId })) {
      if (!(await confirm({ title: "Please confirm", description: `${w} Continue?`, confirmLabel: "Proceed" }))) return;
    }
    try {
      const loan = useDB.getState().update((d) =>
        disburseLoan(d, {
          productId: productId || undefined, memberId, branchId, date, due: emiOn ? onEmiDue : due, amount: q.amt, rate: num(rate), schemeId, ltv: num(ltv), pledgeRate: num(pledge), penaltyRate: num(pen), pf: num(pf), staffId,
          items, emiN: n || undefined, mode, accountId, ref, witness, remarks, packet,
        }),
      );
      toast.success(`Loan ${loan.no} created successfully`);
      router.push(`/gold/loans/${loan.id}`);
      printTicket(useDB.getState().db!, loan);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the loan");
    }
  };

  const msg = !q.L ? "Enter loan amount and gold value" : q.amt > q.elig ? `Loan exceeds eligible amount ${inr(q.elig)} — submit will be blocked` : q.L > cap ? `LTV exceeds ${cap}% — confirmation required` : q.L > 75 ? `LTV elevated — within ${q.ltv}% limit` : "LTV OK — within limit";

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="New gold loan" titleMuted="value, lend, ticket." backHref="/gold/loans" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card>
            <CardHeader eyebrow="Customer" index="01" title="Member" actions={<Button asChild size="sm" variant="outline"><Link href="/members/new">Register new member</Link></Button>} />
            <CardContent className="space-y-3">
              <MemberPicker db={db} memberId={memberId} onChange={setMemberId} error={errs.member} />
              {member && <p className="text-sm text-muted-foreground">{member.mobile} · {member.code}{member.aadhaar ? ` · Aadhaar ${member.aadhaar}` : ""}</p>}
              {active.length > 0 && <Alert tone="warning">This customer has {active.length} active loan(s) totalling {inr(active.reduce((a, l) => a + outP(l), 0))}. Verify gold collateral before disbursing.</Alert>}
              {history.length > 0 && <p className="text-xs text-muted-foreground">Loan history: {history.map((l) => `${l.no} ${dshort(l.date)} ${l.status}`).join(" · ")}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Collateral" index="02" title="Gold items pledged" actions={<Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, blankItem(types[0]?.name ?? "")])}><Plus /> Add item</Button>} />
            <CardContent className="space-y-3">
              {items.map((it, i) => (
                <div key={i} className="relative rounded-xl border border-border p-4">
                  {items.length > 1 && <Button type="button" size="icon-sm" variant="ghost" className="absolute right-2 top-2" aria-label={`Remove item ${i + 1}`} onClick={() => { const next = items.filter((_, k) => k !== i); setItems(next); if (!amtManual && schemeId) setAmount(autoAmount(ltv, next)); }}><Trash2 /></Button>}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Item type" required><Select value={it.type} onValueChange={(v) => upd(i, { type: v })} options={types.map((t) => ({ value: t.name, label: t.name }))} /></Field>
                    <Field label="Purity" required><Select value={it.purity} onValueChange={(v) => upd(i, { purity: v })} options={PURITIES.map((p) => ({ value: p, label: `${p} Carat` }))} /></Field>
                    <Field label="Gross weight (g)" required error={errs[`gross${i}`]}><Input type="number" step="0.001" min="0" placeholder="0.000" value={it.gross} onChange={(e) => upd(i, { gross: e.target.value })} aria-invalid={!!errs[`gross${i}`]} /></Field>
                    <Field label="Stone weight (g)" error={errs[`stone${i}`]}><Input type="number" step="0.001" min="0" value={it.stone} onChange={(e) => upd(i, { stone: e.target.value })} aria-invalid={!!errs[`stone${i}`]} /></Field>
                    <Field label="Pieces" error={errs[`pieces${i}`]}><Input type="number" step="1" min="1" value={it.pieces} onChange={(e) => upd(i, { pieces: e.target.value })} /></Field>
                    <Field label="Hallmark no"><Input value={it.hallmark} onChange={(e) => upd(i, { hallmark: e.target.value })} placeholder="Optional" /></Field>
                    <Field label="Description"><Input value={it.desc} onChange={(e) => upd(i, { desc: e.target.value })} /></Field>
                    <Field label="Photo (optional)"><Input type="file" accept="image/*" onChange={async (e) => { const p = await readPhoto(e.target.files?.[0]); upd(i, { photo: p }); if (p) toast.success("Photo attached"); }} /></Field>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">Net weight: <b className="tabular text-foreground">{Math.max(0, num(it.gross) - num(it.stone)).toFixed(3)} g</b></p>
                </div>
              ))}
              <Panel>
                <PRow label="Total net weight">{q.items.reduce((a, i) => a + i.net, 0).toFixed(3)} g</PRow>
                <PRow label="Market value">{inr(q.val)}</PRow>
                <PRow label={`Suggested loan (${q.ltv}% LTV)`} tone="success">{inr(q.elig)}</PRow>
              </Panel>
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Terms" index="03" title="Loan terms" />
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Branch"><Select value={branchId} onValueChange={(v) => { setBranchId(v); setAccountId(defaultAccount(db, mode, v)); }} options={db.branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
              {productsOf(db).some((p) => p.active) && (
                <Field label="Loan product" hint={product ? `Fixed: ${product.tenureDays} days${product.amountPerGram ? `, up to ${inr(product.amountPerGram)}/g` : ""}${product.maxAmount ? `, max ${inr(product.maxAmount)}` : ""}` : "Optional: fixes the terms"}>
                  <Select value={productId} onValueChange={(v) => (v ? onProduct(v) : setProductId(""))} placeholder="Custom (choose a scheme)" options={productsOf(db).filter((p) => p.active).map((p) => ({ value: p.id, label: p.name }))} />
                </Field>
              )}
              <Field label="Loan scheme" required><Select value={schemeId} disabled={locked} onValueChange={onScheme} placeholder="Select scheme" options={g.schemes.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} /></Field>
              <Field label="Loan date" required error={errs.date}><Input type="date" max={today} value={date} onChange={(e) => { setDate(e.target.value); const sc = schemeById(db, schemeId); if (product && e.target.value) setDue(addDays(e.target.value, product.tenureDays)); else if (sc && e.target.value) setDue(addDays(e.target.value, num(sc.minDays) || 30)); }} aria-invalid={!!errs.date} /></Field>
              <Field label="Due date" required error={errs.due} hint={emiOn ? "Set by the last EMI" : undefined}><Input type="date" value={emiOn ? onEmiDue : due} disabled={emiOn || locked} onChange={(e) => setDue(e.target.value)} aria-invalid={!!errs.due} /></Field>
              <Field label="Loan amount (₹)" required error={errs.amount}><Input type="number" min="1" step="1" value={amount} onChange={(e) => onAmount(e.target.value)} aria-invalid={!!errs.amount} /></Field>
              <Field label="Gold value (₹)"><Input readOnly value={q.val || ""} /></Field>
              <Field label="LTV applied (%)"><Input type="number" min="1" max="100" step="0.01" value={ltv} disabled={locked} onChange={(e) => onLtv(e.target.value)} /></Field>
              <Field label="Interest rate (% p.a.)"><Input type="number" min="0" step="0.01" value={rate} disabled={locked} onChange={(e) => setRate(e.target.value)} /></Field>
              <Field label="Penalty rate (% p.a.)"><Input type="number" min="0" step="0.01" value={pen} disabled={locked} onChange={(e) => setPen(e.target.value)} /></Field>
              <Field label="Gold rate at pledge (₹/g)" error={errs.pledge}><Input type="number" min="1" step="0.01" value={pledge} onChange={(e) => { setPledge(e.target.value); if (!amtManual && schemeId) setAmount(autoAmount(ltv, items, e.target.value)); }} aria-invalid={!!errs.pledge} /></Field>
              <Field label="Processing fee (₹)"><Input type="number" min="0" step="1" value={pf} onChange={(e) => { setPf(e.target.value); setPfManual(true); }} /></Field>
              <Field label="Handled by"><Select value={staffId} onValueChange={setStaffId} options={db.staff.map((s) => ({ value: s.id, label: s.name }))} /></Field>
              <Field label="Repayment"><Select value={emiOn ? "yes" : "no"} disabled={locked} onValueChange={(v) => setEmiOn(v === "yes")} options={[{ value: "no", label: "Bullet repayment" }, { value: "yes", label: "EMI based" }]} /></Field>
              {emiOn && <Field label="No. of EMIs" required error={errs.emi}><Input type="number" min="1" max="60" step="1" value={emiN} onChange={(e) => setEmiN(e.target.value)} aria-invalid={!!errs.emi} /></Field>}
              {emiOn && <Field label="EMI amount (₹)"><Input readOnly value={emi?.amt ?? ""} /></Field>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader eyebrow="Payout" index="04" title="Disbursement" />
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <AccountPick db={db} mode={mode} accountId={accountId} branchId={branchId} amount={q.amt} errors={{ account: errs.account }} onChange={(m, a) => { setMode(m); setAccountId(a); }} />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Transaction reference"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / cheque / UPI ref" /></Field>
                <Field label="Witness name"><Input value={witness} onChange={(e) => setWitness(e.target.value)} placeholder="Optional" /></Field>
                <Field label="Gold packet no"><Input value={packet} onChange={(e) => setPacket(e.target.value)} placeholder="Optional" /></Field>
              </div>
              <Field label="Remarks"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
              {acct && <p className="text-xs text-muted-foreground">Disbursing from {acct.name}</p>}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-4 lg:sticky lg:top-4">
          <Card>
            <CardHeader eyebrow="Live" title="Calculation" />
            <CardContent className="space-y-1">
              <PRow label="Principal">{q.amt ? inr(q.amt) : "₹—"}</PRow>
              <PRow label="Monthly interest">{q.amt ? inr(q.mi) : "₹—"}</PRow>
              <PRow label={`${q.months}-month interest`}>{q.amt ? inr(q.ti) : "₹—"}</PRow>
              <PRow label="Processing fee">{q.amt ? inr(q.pf) : "₹—"}</PRow>
              <PRow label="Net disbursement" strong>{q.amt ? inr(q.net) : "₹—"}</PRow>
              <PRow label="Total payable">{q.amt ? inr(q.tot) : "₹—"}</PRow>
              <div className="pt-3">
                <PRow label="Loan-to-value">{q.L ? `${q.L.toFixed(1)}%` : "—%"}</PRow>
                <LtvBar value={q.L} cap={cap} />
                <p className={`mt-1.5 text-xs ${q.L > cap || q.amt > q.elig ? "text-danger" : "text-muted-foreground"}`}>{msg}</p>
              </div>
              {emi && (
                <div className="pt-3">
                  <PRow label="EMI">{inr(emi.amt)} × {n}</PRow>
                  <div className="mt-2 max-h-40 overflow-auto text-sm">
                    {emi.rows.map((r) => <div key={r.n} className="flex justify-between py-0.5 text-muted-foreground"><span>#{r.n} · {dshort(r.due)}</span><span className="tabular">{inr(r.p + r.i)}</span></div>)}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-w-0 flex-1 basis-full whitespace-normal sm:basis-0">Create loan and print ticket</Button>
            <Button asChild variant="outline" className="max-sm:flex-1"><Link href="/gold/loans">Cancel</Link></Button>
          </div>
        </div>
      </div>
    </form>
  );
}
