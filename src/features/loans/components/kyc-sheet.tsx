"use client";

import * as React from "react";
import { toast } from "sonner";
import { Eye } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import type { KycMember } from "@/lib/domain/loan-requests";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { KYC_DOCS, readKycFile, saveKyc } from "../lib/kyc";

/** Member KYC review: status, identity numbers and documents. Used before cash is released. */
export function KycSheet({ memberId, loanNo, onClose }: { memberId: string | null; loanNo?: string; onClose: () => void }) {
  return (
    <Sheet open={!!memberId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent size="md">{memberId && <KycForm key={memberId} memberId={memberId} loanNo={loanNo} onClose={onClose} />}</SheetContent>
    </Sheet>
  );
}

function KycForm({ memberId, loanNo, onClose }: { memberId: string; loanNo?: string; onClose: () => void }) {
  const db = useData();
  const member = db.members.find((m) => m.id === memberId) as KycMember;
  const [status, setStatus] = React.useState<string>(member.kyc);
  const [aadhaar, setAadhaar] = React.useState(member.aadhaarFull ?? "");
  const [pan, setPan] = React.useState(member.pan ?? "");
  const [docs, setDocs] = React.useState<Record<string, string>>({ ...(member.kycDocs ?? {}) });
  const [fresh, setFresh] = React.useState<Set<string>>(new Set());
  const [error, setError] = React.useState("");

  const attach = async (key: string, file?: File) => {
    if (!file) return;
    try {
      const data = await readKycFile(file);
      setDocs((d) => ({ ...d, [key]: data }));
      setFresh((s) => new Set(s).add(key));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the file");
    }
  };
  const save = () => {
    try {
      useDB.getState().update((d) => saveKyc(d, member.id, { status, aadhaar, pan, docs }));
      toast.success(`KYC saved · ${status}`);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the KYC details");
    }
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>Member KYC · {loanNo ?? member.code}</SheetTitle>
        <SheetDescription>{member.name} · {member.code}</SheetDescription>
      </SheetHeader>
      <SheetBody className="space-y-4">
        <Field label="KYC status" hint="A house verification photo is required before KYC can be set to Verified.">
          <Select value={status} onValueChange={setStatus} options={[{ value: "Pending", label: "Pending" }, { value: "Verified", label: "Verified" }]} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Aadhaar"><Input inputMode="numeric" maxLength={12} placeholder="12 digits" value={aadhaar} onChange={(e) => setAadhaar(e.target.value)} className="tabular" /></Field>
          <Field label="PAN"><Input maxLength={10} placeholder="ABCDE1234F" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} /></Field>
        </div>
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">KYC documents</p>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {KYC_DOCS.map(([key, label]) => (
              <li key={key} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="w-36 text-[13px] font-medium">{label}</span>
                {docs[key] ? <Badge tone="success">{fresh.has(key) ? "Ready to save" : "Saved"}</Badge> : <Badge tone="danger">Missing</Badge>}
                <Input type="file" accept="image/*,application/pdf" aria-label={`Upload ${label}`} onChange={(e) => attach(key, e.target.files?.[0])} className="min-w-0 flex-1 text-xs" />
                {docs[key] && /^data:(image\/|application\/pdf)/.test(docs[key]) && (
                  <Button variant="ghost" size="sm" aria-label={`View ${label}`} onClick={() => window.open(docs[key], "_blank")}><Eye /> View</Button>
                )}
              </li>
            ))}
          </ul>
        </div>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </SheetBody>
      <SheetFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={save}>Save KYC</Button>
      </SheetFooter>
    </>
  );
}
