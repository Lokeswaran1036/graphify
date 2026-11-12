"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Search } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import type { Group } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox, CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader } from "@/components/ui/page";
import { FormActionBar } from "./form-action-bar";
import { eligibleMembers, groupToValues, saveGroup, validateGroup, type GroupErrors, type GroupValues } from "../lib/groups";

export function GroupForm({ group }: { group?: Group }) {
  const db = useData();
  const router = useRouter();
  const [v, setV] = React.useState<GroupValues>(() => groupToValues(db, group));
  const [errors, setErrors] = React.useState<GroupErrors>({});
  const [q, setQ] = React.useState("");

  const set = <K extends keyof GroupValues>(k: K, val: GroupValues[K]) => {
    setV((x) => ({ ...x, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const pool = eligibleMembers(db, group?.id);
  const shown = pool.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase()));
  const selected = new Set([...v.memberIds, ...(v.headId ? [v.headId] : [])]);
  const toggle = (id: string, on: boolean) => set("memberIds", on ? [...v.memberIds, id] : v.memberIds.filter((x) => x !== id));

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const errs = validateGroup(db, v, group?.id);
    setErrors(errs);
    const first = Object.values(errs)[0];
    if (first) {
      toast.error(first);
      return;
    }
    if (run(() => useDB.getState().update((d) => ({ ...saveGroup(d, v, group?.id) })))) {
      toast.success("Group saved");
      router.push("/groups");
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={group ? "Edit group" : "Create group"} description="SHG / JLG group registration." backHref="/groups" />
      <div className="space-y-4">
        <Card>
          <CardHeader title="Group details" />
          <CardContent>
            <Grid cols={3}>
              <Field label="Branch" required error={errors.branchId}>
                <Select aria-label="Branch" value={v.branchId} onValueChange={(x) => set("branchId", x)} placeholder="Select branch" options={db.branches.filter((b) => b.active || b.id === v.branchId).map((b) => ({ value: b.id, label: b.name }))} aria-invalid={!!errors.branchId} />
              </Field>
              <Field label="Group name" required error={errors.name}>
                <Input aria-label="Group name" value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Sri Lakshmi Self Help Group" aria-invalid={!!errors.name} />
              </Field>
              <Field label="Group type" required>
                <Select aria-label="Group type" value={v.type} onValueChange={(x) => set("type", x)} options={[{ value: "JLG", label: "JLG — Joint Liability Group" }, { value: "SHG", label: "SHG — Self Help Group" }]} />
              </Field>
              <Field label="Formation date" required error={errors.formed}>
                <Input aria-label="Formation date" type="date" value={v.formed} onChange={(e) => set("formed", e.target.value)} aria-invalid={!!errors.formed} />
              </Field>
              <Field label="Status">
                <Select aria-label="Status" value={v.status} onValueChange={(x) => set("status", x)} options={["Active", "Inactive"].map((x) => ({ value: x, label: x }))} />
              </Field>
              <Field label="Field agent">
                <Select aria-label="Field agent" value={v.agentId} onValueChange={(x) => set("agentId", x)} placeholder="None" options={db.staff.filter((s) => s.active || s.id === v.agentId).map((s) => ({ value: s.id, label: s.name }))} />
              </Field>
            </Grid>
            <CheckboxField className="mt-4" label="CGT / GRT completed" hint="Group loans stay blocked until the group has passed GRT." checked={v.cgtDone} onCheckedChange={(c) => set("cgtDone", c === true)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Group head / president" actions={<Badge tone="warning">Required</Badge>} />
          <CardContent>
            <Field label="Group head" required error={errors.headId} hint="The head acts as President and is added to the group automatically." className="max-w-md">
              <Select aria-label="Group head" value={v.headId} onValueChange={(x) => set("headId", x)} placeholder="Select group head" options={pool.map((m) => ({ value: m.id, label: m.name }))} aria-invalid={!!errors.headId} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Group members"
            description="Members already in another active group are not listed."
            actions={<Badge tone="success">{selected.size} selected</Badge>}
          />
          <CardContent>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members…" className="pl-9" aria-label="Search members" />
              </div>
              <Button variant="outline" size="sm" onClick={() => set("memberIds", [...new Set([...v.memberIds, ...shown.map((m) => m.id)])])}>Select all</Button>
              <Button variant="outline" size="sm" onClick={() => set("memberIds", [])}>Clear all</Button>
            </div>
            {pool.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                No eligible members. <Link href="/members/new" className="text-primary hover:underline">Register a member</Link> first.
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border">
                {shown.map((m) => {
                  const isHead = m.id === v.headId;
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <Checkbox checked={selected.has(m.id)} disabled={isHead} onCheckedChange={(c) => toggle(m.id, c === true)} aria-label={`Include ${m.name}`} />
                      <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
                      {isHead && <Badge tone="primary">President</Badge>}
                      <span className="tabular hidden text-muted-foreground sm:inline">{m.mobile}</span>
                      <span className="hidden w-24 text-right text-muted-foreground sm:inline">{m.code}</span>
                    </li>
                  );
                })}
                {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No members match “{q}”.</li>}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Meeting schedule" />
          <CardContent>
            <Grid cols={4}>
              <Field label="Frequency">
                <Select aria-label="Frequency" value={v.meetingFreq} onValueChange={(x) => set("meetingFreq", x)} options={["Weekly", "Fortnightly", "Monthly"].map((x) => ({ value: x, label: x }))} />
              </Field>
              <Field label="Day / date" error={errors.meetingDay}>
                <Input aria-label="Day / date" value={v.meetingDay} onChange={(e) => set("meetingDay", e.target.value)} placeholder="e.g. Monday or 15" aria-invalid={!!errors.meetingDay} />
              </Field>
              <Field label="Time">
                <Input aria-label="Time" type="time" value={v.meetingTime} onChange={(e) => set("meetingTime", e.target.value)} />
              </Field>
              <Field label="Venue">
                <Input aria-label="Venue" value={v.venue} onChange={(e) => set("venue", e.target.value)} placeholder="Village / community hall" />
              </Field>
            </Grid>
          </CardContent>
        </Card>
      </div>

      <FormActionBar>
        <Button type="submit">
          <Check /> {group ? "Save group" : "Create group"}
        </Button>
        <Button asChild variant="outline">
          <Link href="/groups">Cancel</Link>
        </Button>
      </FormActionBar>
    </form>
  );
}
