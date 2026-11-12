"use client";

import * as React from "react";
import { MoreHorizontal, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { submitForm } from "@/lib/domain/form-errors";
import { inr, num } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { deleteProduct, gold, productsOf, saveProduct, schemeById } from "../lib/engine";
import type { GoldProduct } from "../lib/types";

export function GoldProductsPage() {
  const db = useData();
  const rows = productsOf(db);
  const [edit, setEdit] = React.useState<GoldProduct | "new" | null>(null);
  const toggle = (p: GoldProduct) => run(() => useDB.getState().update((d) => void saveProduct(d, { ...p, active: !p.active })), p.active ? "Product disabled" : "Product enabled");
  const remove = (p: GoldProduct) => run(() => useDB.getState().update((d) => deleteProduct(d, p.id)), "Product deleted");

  const columns: Column<GoldProduct>[] = [
    { id: "n", header: "Product", accessor: (r) => r.name },
    { id: "s", header: "Scheme", accessor: (r) => schemeById(db, r.schemeId)?.name ?? "–" },
    { id: "t", header: "Tenure", align: "right", accessor: (r) => r.tenureDays, cell: (r) => `${r.tenureDays} days` },
    { id: "g", header: "Per gram", align: "right", accessor: (r) => r.amountPerGram, cell: (r) => (r.amountPerGram ? inr(r.amountPerGram) : "No cap") },
    { id: "m", header: "Max ticket", align: "right", accessor: (r) => r.maxAmount, cell: (r) => (r.maxAmount ? inr(r.maxAmount) : "No cap") },
    { id: "u", header: "Loans", align: "right", accessor: (r) => gold(db).loans.filter((l) => l.productId === r.id).length },
    { id: "a", header: "Status", accessor: (r) => (r.active ? "Active" : "Disabled"), cell: (r) => <Badge tone={r.active ? "success" : "neutral"}>{r.active ? "Active" : "Disabled"}</Badge> },
    {
      id: "act", header: "", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setEdit(r)}><Pencil /> Edit</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toggle(r)}><Power /> {r.active ? "Disable" : "Enable"}</DropdownMenuItem>
            <DropdownMenuItem danger onSelect={() => remove(r)}><Trash2 /> Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Gold loan products" description="Ready-made gold loans: the scheme, tenure and ticket limits are fixed, so staff only enter the ornaments." actions={<Button onClick={() => setEdit("new")}><Plus /> New product</Button>} />
      <Card>
        <CardContent className="pt-4">
          <DataTable columns={columns} rows={rows} name="gold-products" getRowId={(r) => r.id} />
        </CardContent>
      </Card>
      {edit && <ProductDialog product={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function ProductDialog({ product, onClose }: { product: GoldProduct | null; onClose: () => void }) {
  const db = useData();
  const schemes = gold(db).schemes.filter((s) => s.active);
  const [f, setF] = React.useState({
    name: product?.name ?? "", schemeId: product?.schemeId ?? schemes[0]?.id ?? "", tenureDays: String(product?.tenureDays ?? 180),
    amountPerGram: String(product?.amountPerGram ?? ""), maxAmount: String(product?.maxAmount ?? ""), active: product?.active ?? true,
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const set = (k: "name" | "tenureDays" | "amountPerGram" | "maxAmount") => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const sc = schemeById(db, f.schemeId);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(
      () => useDB.getState().update((d) => (saveProduct(d, { id: product?.id, name: f.name, schemeId: f.schemeId, tenureDays: num(f.tenureDays), amountPerGram: num(f.amountPerGram), maxAmount: num(f.maxAmount), active: f.active }), true)),
      (er) => setErrors(er as Record<string, string>),
      product ? "Product updated" : "Product created",
    );
    if (ok) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{product ? `Edit ${product.name}` : "New gold loan product"}</DialogTitle>
            <DialogDescription>Rate, LTV and penalty come from the scheme and cannot be changed on the loan.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name" required error={errors.name} className="sm:col-span-2"><Input value={f.name} onChange={set("name")} autoFocus maxLength={40} /></Field>
            <Field label="Scheme" required className="sm:col-span-2" hint={sc ? `${sc.rate}% p.a. · ${sc.ltv}% LTV · ${sc.minDays} to ${sc.maxDays} days` : undefined}>
              <Select value={f.schemeId} onValueChange={(v) => setF((p) => ({ ...p, schemeId: v }))} options={schemes.map((s) => ({ value: s.id, label: s.name }))} />
            </Field>
            <Field label="Tenure (days)" required><Input inputMode="numeric" value={f.tenureDays} onChange={set("tenureDays")} /></Field>
            <Field label="Loan per gram (₹)" hint="Net weight. Empty = no cap."><Input inputMode="decimal" value={f.amountPerGram} onChange={set("amountPerGram")} /></Field>
            <Field label="Maximum ticket (₹)" hint="Empty = no cap."><Input inputMode="decimal" value={f.maxAmount} onChange={set("maxAmount")} /></Field>
            <div className="flex items-end"><CheckboxField label="Available for new loans" checked={f.active} onCheckedChange={(v) => setF((p) => ({ ...p, active: v === true }))} /></div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">{product ? "Save" : "Create product"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
