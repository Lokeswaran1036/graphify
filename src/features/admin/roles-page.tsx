"use client";

import * as React from "react";
import { Check, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { NAV } from "@/lib/nav";
import { deniedFor, FULL_ACCESS_ROLE } from "@/lib/access";
import { PERMISSIONS, permsFor, type Permission } from "@/lib/permissions";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { addRole, deleteRole, resetPerms, roleDeleteBlock, saveAccess, savePerms } from "./lib";

const TOTAL = NAV.reduce((n, g) => n + g.items.length, 0);

export function RolesPage() {
  const db = useData();
  const [role, setRole] = React.useState(db.roles.find(([r]) => r !== FULL_ACCESS_ROLE)?.[0] ?? FULL_ACCESS_ROLE);
  const [adding, setAdding] = React.useState(false);

  const users = (r: string) => db.staff.filter((s) => s.role === r).length;
  const savedKey = deniedFor(db, role).join("|");

  return (
    <>
      <PageHeader
        title="Roles & Access"
        description="Choose which menus each role can open. Changes apply the next time that user opens a page."
        backHref="/settings"
        actions={<Button onClick={() => setAdding(true)}><Plus /> Add role</Button>}
      />

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit">
          <CardContent className="space-y-1.5 pt-4">
            {db.roles.map(([r, hint]) => {
              const on = r === role;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  aria-pressed={on}
                  className={cn("flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors", on ? "border-primary bg-primary-soft" : "border-transparent hover:bg-muted/60")}
                >
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", on ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06]")}>
                    {r === FULL_ACCESS_ROLE ? <Lock className="size-4" /> : <ShieldCheck className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{r}</span>
                    <span className="block truncate text-xs text-muted-foreground">{hint} · {users(r)} user{users(r) === 1 ? "" : "s"}</span>
                  </span>
                </button>
              );
            })}
          </CardContent>
        </Card>
        <AccessMatrix key={role + "::" + savedKey} role={role} onDeleted={() => setRole(FULL_ACCESS_ROLE)} />
      </div>
      {adding && <AddRoleDialog onClose={() => setAdding(false)} onAdded={setRole} />}
    </>
  );
}

function AccessMatrix({ role, onDeleted }: { role: string; onDeleted: () => void }) {
  const db = useData();
  const confirm = useConfirm();
  const locked = role === FULL_ACCESS_ROLE;
  const saved = React.useMemo(() => new Set(deniedFor(db, role)), [db, role]);
  const [denied, setDenied] = React.useState<Set<string>>(() => new Set(saved));

  const dirty = denied.size !== saved.size || [...denied].some((h) => !saved.has(h));
  const allowed = locked ? TOTAL : TOTAL - denied.size;

  const toggle = (href: string, on: boolean) =>
    setDenied((d) => {
      const n = new Set(d);
      if (on) n.delete(href);
      else n.add(href);
      return n;
    });
  const setGroup = (hrefs: string[], on: boolean) =>
    setDenied((d) => {
      const n = new Set(d);
      hrefs.forEach((h) => (on ? n.delete(h) : n.add(h)));
      return n;
    });

  const save = () => {
    run(() => useDB.getState().update((d) => saveAccess(d, role, [...denied])), `Access saved for ${role}`);
  };
  const remove = async () => {
    const why = roleDeleteBlock(db, role);
    if (why) return void toast.error(why);
    if (!(await confirm({ title: `Delete the ${role} role?`, description: "Its menu permissions are removed too.", confirmLabel: "Delete role", tone: "danger" }))) return;
    if (run(() => useDB.getState().update((d) => deleteRole(d, role)), "Role deleted") === true) onDeleted();
  };

  return (
    <>
        <Card>
          <CardHeader
            title={`Access — ${role}`}
            description={locked ? "Admin always has full access and cannot be restricted." : `${allowed} of ${TOTAL} menus allowed`}
            actions={<Badge tone={locked ? "primary" : allowed === TOTAL ? "success" : "warning"}>{locked ? "Full access" : `${allowed}/${TOTAL}`}</Badge>}
          />
          <CardContent className="space-y-5">
            {NAV.map((g) => {
              const hrefs = g.items.map((i) => i.href);
              const okCount = locked ? hrefs.length : hrefs.filter((h) => !denied.has(h)).length;
              return (
                <section key={g.id} aria-label={g.label}>
                  <div className="mb-2 flex items-center gap-3 border-b border-border pb-1.5">
                    <g.icon className="size-4 text-primary" />
                    <h3 className="text-sm font-bold tracking-tight">{g.label}</h3>
                    <span className="eyebrow text-muted-foreground">{okCount}/{hrefs.length}</span>
                    {!locked && (
                      <span className="ml-auto flex gap-3 text-xs font-medium">
                        <button type="button" className="text-primary hover:underline" onClick={() => setGroup(hrefs, true)}>Allow all</button>
                        <button type="button" className="text-danger hover:underline" onClick={() => setGroup(hrefs, false)}>Deny all</button>
                      </span>
                    )}
                  </div>
                  <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
                    {g.items.map((it) => {
                      const on = locked || !denied.has(it.href);
                      return (
                        <label key={it.href} className={cn("flex items-start gap-2.5 rounded-lg px-2 py-1.5", locked ? "opacity-70" : "cursor-pointer hover:bg-muted/50")}>
                          <Checkbox checked={on} disabled={locked} onCheckedChange={(c) => toggle(it.href, c === true)} aria-label={`${it.label} for ${role}`} className="mt-0.5" />
                          <span className="min-w-0">
                            <span className="block text-[13.5px] font-medium">{it.label}</span>
                            <span className="block truncate text-[11.5px] text-muted-foreground">{it.href}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </CardContent>
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 sm:px-6">
            {!locked && (
              <Button variant="ghost" className="text-danger hover:text-danger" onClick={remove}><Trash2 /> Delete role</Button>
            )}
            <span className="ml-auto text-xs text-muted-foreground">{dirty ? "Unsaved changes" : "All changes saved"}</span>
            <Button variant="outline" disabled={!dirty} onClick={() => setDenied(new Set(saved))}>Cancel</Button>
            <Button disabled={locked || !dirty} onClick={save}><Check /> Save access</Button>
          </div>
        </Card>
      <ActionsCard role={role} />
    </>
  );
}

/** What a role may do beyond opening menus. An Admin ticks or unticks actions; Admin itself always has all of them. */
function ActionsCard({ role }: { role: string }) {
  const db = useData();
  const keys = Object.keys(PERMISSIONS) as Permission[];
  const saved = permsFor(db, role);
  const locked = role === FULL_ACCESS_ROLE;
  const isAdmin = db.user.role === FULL_ACCESS_ROLE;
  const [draft, setDraft] = React.useState<{ role: string; set: Set<Permission> }>({ role, set: new Set(saved) });
  // switching role (or saved changes) starts from what is saved for it
  const mine = draft.role === role ? draft.set : new Set(saved);
  const dirty = keys.some((k) => mine.has(k) !== saved.includes(k));
  const toggle = (k: Permission) => setDraft({ role, set: (() => { const n = new Set(mine); if (n.has(k)) n.delete(k); else n.add(k); return n; })() });
  const custom = !!db.perms?.[role];
  return (
    <Card className="mt-4">
      <CardHeader title="What this role can do" description="Beyond the menus, these actions are checked every time something is saved. Untick an action to stop this role doing it." />
      <CardContent>
        <ul className="grid gap-2 sm:grid-cols-2">
          {keys.map((k) => (
            <li key={k}>
              <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-xl border border-border px-3 py-2 text-sm", locked && "cursor-default opacity-80")}>
                <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={locked || mine.has(k)} disabled={locked || !isAdmin} onChange={() => toggle(k)} />
                <span>{PERMISSIONS[k].label}</span>
              </label>
            </li>
          ))}
        </ul>
        {locked ? (
          <p className="mt-3 text-xs text-muted-foreground">Admin can do every action and cannot be limited.</p>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button disabled={!dirty || !isAdmin} onClick={() => run(() => useDB.getState().update((d) => savePerms(d, role, [...mine])), "Actions saved")}><Check /> Save actions</Button>
            <Button variant="outline" disabled={!dirty} onClick={() => setDraft({ role, set: new Set(saved) })}>Cancel</Button>
            <Button variant="ghost" disabled={!custom || !isAdmin} onClick={() => run(() => useDB.getState().update((d) => resetPerms(d, role)), "Back to the standard actions for this role")}>Reset to standard</Button>
            <span className="ml-auto text-xs text-muted-foreground">{custom ? "Customised" : "Standard for this role"}{dirty && " · unsaved changes"}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AddRoleDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (r: string) => void }) {
  const [name, setName] = React.useState("");
  const [desc, setDesc] = React.useState("");
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (addRole(d, name, desc), true)), setErrors, "Role added");
    if (ok) {
      onAdded(name.trim());
      onClose();
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Add role</DialogTitle>
            <DialogDescription>A new role starts with the Field Agent menus and rules; widen or narrow the menus here.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <Field label="Role name" required error={errors.name}>
              <Input value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} autoFocus />
            </Field>
            <Field label="What it is for">
              <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Back-office collections" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Add role</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
