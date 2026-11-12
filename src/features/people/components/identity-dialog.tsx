"use client";

import * as React from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { BUREAUS, MIN_BUREAU_SCORE, aadhaarValid, bureauView, panCheck, saveIdentity } from "@/lib/domain/identity";
import { dshow } from "@/lib/utils";
import type { Member } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";

const Result = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <p className={`flex items-center gap-1.5 text-xs ${ok ? "text-success" : "text-danger"}`}>{ok ? <CheckCircle2 className="size-3.5" /> : <CircleAlert className="size-3.5" />}{children}</p>
);

/** Aadhaar / PAN format checks and the credit-bureau score of a member. */
export function IdentityDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const db = useData();
  type Full = Member & { aadhaarFull?: string };
  const m = (db.members.find((x) => x.id === member.id) ?? member) as Full;
  const view = bureauView(db, m);
  const [f, setF] = React.useState({ aadhaar: m.aadhaarFull ?? "", pan: m.pan ?? "", bureau: m.bureau?.bureau ?? BUREAUS[0], score: m.bureau ? String(m.bureau.score) : "", enquiryDate: m.bureau?.date ?? db.businessDate, ref: m.bureau?.ref ?? "" });
  const set = (k: "aadhaar" | "pan" | "score" | "enquiryDate" | "ref") => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const pan = f.pan.trim() ? panCheck(f.pan) : null;
  const aad = f.aadhaar.trim() ? aadhaarValid(f.aadhaar) : null;
  const score = f.score.trim() === "" ? null : Number(f.score);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (run(() => useDB.getState().update((d) => (saveIdentity(d, { memberId: m.id, ...f }), true)), "Identity and credit details saved")) onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Identity and credit check: {m.name}</DialogTitle>
            <DialogDescription>Numbers are checked for a valid form (Aadhaar check digit, PAN pattern). Nothing is sent to UIDAI, NSDL or a bureau: enter the score from the bureau report you pulled.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Aadhaar number">
              <Input inputMode="numeric" value={f.aadhaar} onChange={set("aadhaar")} autoComplete="off" maxLength={14} />
              {aad !== null && <Result ok={aad}>{aad ? "Valid Aadhaar number" : "Not a valid Aadhaar number"}</Result>}
              {m.idChecks?.aadhaar && <p className="text-xs text-muted-foreground">Checked {dshow(m.idChecks.aadhaar.at.slice(0, 10))} by {m.idChecks.aadhaar.by}</p>}
            </Field>
            <Field label="PAN">
              <Input value={f.pan} onChange={set("pan")} autoCapitalize="characters" maxLength={10} />
              {pan && <Result ok={pan.ok}>{pan.ok ? `Valid PAN (${pan.holder})` : "Not a valid PAN"}</Result>}
              {m.idChecks?.pan && <p className="text-xs text-muted-foreground">Checked {dshow(m.idChecks.pan.at.slice(0, 10))} by {m.idChecks.pan.by}</p>}
            </Field>
            <div className="sm:col-span-2"><p className="mb-1 text-sm font-semibold">Credit bureau</p>
              {view && <p className="text-xs text-muted-foreground">Saved: {view.record.bureau} score <b className="text-foreground">{view.record.score}</b> on {dshow(view.record.date)} {view.passes ? <Badge tone="success">Meets {MIN_BUREAU_SCORE}</Badge> : <Badge tone="danger">Below {MIN_BUREAU_SCORE}</Badge>} {view.stale && <Badge tone="warning">Older than 90 days</Badge>}</p>}
            </div>
            <Field label="Bureau"><Select value={f.bureau} onValueChange={(v) => setF((p) => ({ ...p, bureau: v }))} options={BUREAUS.map((b) => ({ value: b, label: b }))} /></Field>
            <Field label="Score (300 to 900)">
              <Input inputMode="numeric" value={f.score} onChange={set("score")} />
              {score !== null && Number.isFinite(score) && score >= 300 && score <= 900 && <Result ok={score >= MIN_BUREAU_SCORE}>{score >= MIN_BUREAU_SCORE ? `Meets the minimum ${MIN_BUREAU_SCORE}` : `Below the minimum ${MIN_BUREAU_SCORE}: new loans are blocked`}</Result>}
            </Field>
            <Field label="Report date"><Input type="date" value={f.enquiryDate} max={db.businessDate} onChange={set("enquiryDate")} /></Field>
            <Field label="Report reference"><Input value={f.ref} onChange={set("ref")} placeholder="Optional" /></Field>
          </DialogBody>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Save checks</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
