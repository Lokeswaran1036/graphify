"use client";

import * as React from "react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { memberOf } from "@/lib/engine";
import { useData, useDB } from "@/lib/store";
import type { Group, Member } from "@/lib/types";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setKycStatus, transferMember } from "../lib/groups";

const membersOf = (db: ReturnType<typeof useData>, g: Group) => g.memberIds.map((id) => memberOf(db, id)).filter((m): m is Member => !!m);

export function VerifyKycDialog({ group, open, onClose }: { group: Group; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">{open && <VerifyKyc group={group} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function VerifyKyc({ group, onClose }: { group: Group; onClose: () => void }) {
  const db = useData();
  const members = membersOf(db, group);
  const [checked, setChecked] = React.useState<Record<string, boolean>>(() => Object.fromEntries(members.map((m) => [m.id, m.kyc === "Verified"])));
  const save = () => {
    if (run(() => useDB.getState().update((d) => {
      setKycStatus(d, checked);
      return true;
    }), "KYC status updated")) onClose();
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Verify KYC — {group.name}</DialogTitle>
        <DialogDescription>A member can be marked Verified only when an Aadhaar or PAN is on file.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/60 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-semibold">Verified</th>
                <th className="px-3 py-2 font-semibold">Member</th>
                <th className="px-3 py-2 font-semibold">Aadhaar</th>
                <th className="px-3 py-2 font-semibold">PAN</th>
                <th className="px-3 py-2 font-semibold">Current</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-border/60">
                  <td className="px-3 py-2"><Checkbox checked={checked[m.id]} onCheckedChange={(c) => setChecked((x) => ({ ...x, [m.id]: c === true }))} aria-label={`Verify ${m.name}`} /></td>
                  <td className="px-3 py-2 font-medium">{m.name}</td>
                  <td className="tabular px-3 py-2">{m.aadhaar || "—"}</td>
                  <td className="px-3 py-2">{m.pan || "—"}</td>
                  <td className="px-3 py-2"><StatusBadge status={m.kyc} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={save}>Save KYC status</Button>
      </DialogFooter>
    </>
  );
}

export function TransferDialog({ group, open, onClose }: { group: Group; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">{open && <Transfer group={group} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function Transfer({ group, onClose }: { group: Group; onClose: () => void }) {
  const db = useData();
  const movable = membersOf(db, group).filter((m) => m.id !== group.headId);
  const targets = db.groups.filter((x) => x.id !== group.id && x.status === "Active");
  const [memberId, setMemberId] = React.useState(movable[0]?.id ?? "");
  const [toId, setToId] = React.useState(targets[0]?.id ?? "");
  const move = () => {
    const msg = run(() => useDB.getState().update((d) => transferMember(d, group.id, memberId, toId)));
    if (msg) {
      toast.success(msg);
      onClose();
    }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Transfer member</DialogTitle>
        <DialogDescription>Move a member out of {group.name}. Only members without active loans or savings in this group can be transferred.</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Member">
          <Select aria-label="Member" value={memberId} onValueChange={setMemberId} options={movable.map((m) => ({ value: m.id, label: m.name }))} />
        </Field>
        <Field label="To group">
          <Select aria-label="To group" value={toId} onValueChange={setToId} options={targets.map((g) => ({ value: g.id, label: g.name }))} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={move} disabled={!movable.length || !targets.length}>Transfer</Button>
      </DialogFooter>
    </>
  );
}
