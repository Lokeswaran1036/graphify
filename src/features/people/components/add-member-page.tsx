"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { Grid, PageHeader } from "@/components/ui/page";
import { GROUP_ROLES, addMemberToGroup } from "../lib/groups";
import { RecordNotFound } from "./record-not-found";

export function AddMemberPage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const router = useRouter();
  const g = db.groups.find((x) => x.id === id);
  const [memberId, setMemberId] = React.useState("");
  const [role, setRole] = React.useState<string>("Member");
  const [error, setError] = React.useState("");
  if (!g) return <RecordNotFound what="Group" href="/groups" />;

  const avail = db.members.filter((m) => m.active && !m.groupId);
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!memberId) return setError("Select a member");
    if (run(() => useDB.getState().update((d) => {
      addMemberToGroup(d, g.id, memberId, role);
      return true;
    }))) {
      toast.success("Member added to group");
      router.push(`/groups/${g.id}`);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title="Add member to group" description={g.name} backHref={`/groups/${g.id}`} />
      <Card className="max-w-3xl">
        <CardContent className="space-y-4 pt-5">
          <Grid cols={2}>
            <Field label="Member" required error={error}>
              <Select aria-label="Member"
                value={memberId}
                onValueChange={(x) => {
                  setMemberId(x);
                  setError("");
                }}
                placeholder="Select member"
                options={avail.map((m) => ({ value: m.id, label: `${m.name} — ${m.mobile} (${m.code})` }))}
                aria-invalid={!!error}
              />
            </Field>
            <Field label="Role in group">
              <Select aria-label="Role in group" value={role} onValueChange={setRole} options={GROUP_ROLES.map((x) => ({ value: x, label: x }))} />
            </Field>
          </Grid>
          {avail.length === 0 ? (
            <Alert tone="warning" title="No members available">
              Every active member already belongs to a group. <Link href="/members/new" className="font-medium underline">Register a new member</Link> or remove one from their current group first.
            </Alert>
          ) : (
            <p className="text-[13px] text-muted-foreground">Only members not already in an active group are listed. Remove a member from their current group first to move them.</p>
          )}
        </CardContent>
        <CardFooter>
          <Button asChild variant="outline"><Link href={`/groups/${g.id}`}>Cancel</Link></Button>
          <Button type="submit" disabled={avail.length === 0}>Add to group</Button>
        </CardFooter>
      </Card>
    </form>
  );
}
