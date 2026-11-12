"use client";

import * as React from "react";
import { Copy, KeyRound, Mail, MoreHorizontal, Pencil, Plus, Power, Smartphone, Trash2, Wand2 } from "lucide-react";
import { useAuth } from "@/lib/auth-store";
import { generatePassword, lockRemainingMs, passwordProblem } from "@/lib/auth";
import { toast } from "sonner";
import { useData, useDB } from "@/lib/store";
import { branchName } from "@/lib/engine";
import { run } from "@/lib/actions";
import { submitForm, type FieldErrors } from "@/lib/domain/form-errors";
import { dshow, inr } from "@/lib/utils";
import type { Staff } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckboxField, Field, Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { deleteStaff, markWelcome, saveStaff, setStaffActive, setStaffOtp, staffDeleteBlock, suggestUsername, welcomeNote, type StaffInput } from "./lib";

const handle = (db: ReturnType<typeof useData>, s: Staff) => s.username ?? suggestUsername(db, s.name, s.id);

export function UsersPage() {
  const db = useData();
  const confirm = useConfirm();
  const [editing, setEditing] = React.useState<Staff | "new" | null>(null);
  const [welcome, setWelcome] = React.useState<Staff | null>(null);
  const [pwFor, setPwFor] = React.useState<Staff | null>(null);
  const isAdmin = db.user.role === "Admin";

  const remove = async (s: Staff) => {
    const why = staffDeleteBlock(db, s);
    if (why) return void toast.error(why);
    if (!(await confirm({ title: `Delete ${s.name}?`, description: "This record will be removed permanently.", confirmLabel: "Delete", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => deleteStaff(d, s.id)), "User deleted");
  };
  const toggleActive = async (s: Staff) => {
    const on = !s.active;
    if (!on && s.name === db.user.name) return void toast.error("You cannot disable the signed-in user");
    if (!on && !(await confirm({ title: `Disable ${s.name}?`, description: "They stay on record but are hidden from new assignments.", confirmLabel: "Disable", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => setStaffActive(d, s.id, on)), on ? `${s.name} enabled` : `${s.name} disabled`);
  };
  const toggleOtp = async (s: Staff) => {
    const on = !s.otpLogin;
    if (on && !(s.mobile ?? "").trim()) return void toast.error(`Add a mobile number for ${s.name} first (Edit user)`);
    if (on && !(await confirm({ title: `Turn on mobile OTP for ${s.name}?`, description: `Sign-in will use a one-time password sent to ${s.mobile || "their mobile number"}.`, confirmLabel: "Turn on" }))) return;
    run(() => useDB.getState().update((d) => setStaffOtp(d, s.id, on)), on ? "Mobile OTP turned on" : "Mobile OTP turned off");
  };

  const columns: Column<Staff>[] = [
    { id: "name", header: "Name", accessor: (r) => r.name, cell: (r) => <span className="font-medium">{r.name}</span> },
    {
      id: "contact", header: "Contact", accessor: (r) => [r.mobile, r.email].filter(Boolean).join(" · "),
      cell: (r) => (r.mobile || r.email ? <span className="block text-[13px] leading-5">{r.mobile && <span className="block">{r.mobile}</span>}{r.email && <span className="block max-w-[14rem] truncate text-muted-foreground">{r.email}</span>}</span> : <span className="text-muted-foreground">—</span>),
    },
    { id: "username", header: "Username", accessor: (r) => handle(db, r), cell: (r) => <code className="text-[13px]">{handle(db, r)}</code> },
    { id: "branch", header: "Branch", accessor: (r) => branchName(db, r.branchId) },
    { id: "role", header: "Role", accessor: (r) => r.role, cell: (r) => <Badge tone="primary">{r.role}</Badge> },
    { id: "designation", header: "Designation", accessor: (r) => r.designation },
    {
      id: "access", header: "Sign-in", accessor: (r) => (r.otpLogin ? "Mobile OTP" : "Password"),
      cell: (r) => (r.otpLogin ? <Badge tone="info">Mobile OTP</Badge> : <span className="text-muted-foreground">Password</span>),
    },
    {
      id: "pw", header: "Password", accessor: (r) => (!r.auth ? "Not set" : r.auth.mustChange ? "Temporary" : "Set"),
      cell: (r) => (!r.auth ? <Badge tone="warning">Not set</Badge> : lockRemainingMs(r.auth) > 0 ? <Badge tone="danger">Locked</Badge> : r.auth.mustChange ? <Badge tone="info">Temporary</Badge> : <Badge tone="success">Set</Badge>),
    },
    { id: "ctc", header: "CTC", align: "right", accessor: (r) => r.ctc, cell: (r) => inr(r.ctc) },
    {
      id: "last", header: "Last login", accessor: (r) => r.lastLogin ?? "",
      cell: (r) => (r.lastLogin ? dshow(r.lastLogin.slice(0, 10)) + " " + new Date(r.lastLogin).toTimeString().slice(0, 5) : <span className="text-muted-foreground">Never</span>),
      exportValue: (r) => r.lastLogin ?? "",
    },
    { id: "status", header: "Status", accessor: (r) => (r.active ? "Active" : "Inactive"), cell: (r) => <StatusBadge status={r.active ? "Active" : "Inactive"} /> },
    {
      id: "actions", header: "Actions", noExport: true, sortable: false, align: "right",
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setEditing(r)}><Pencil /> Edit</Button>
          <Button variant="outline" size="sm" onClick={() => toggleActive(r)}><Power /> {r.active ? "Disable" : "Enable"}</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${r.name}`}><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isAdmin && <DropdownMenuItem onSelect={() => setPwFor(r)}><KeyRound /> {r.auth ? "Reset password" : "Set password"}</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => setWelcome(r)}><Mail /> Resend welcome</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => toggleOtp(r)}><Smartphone /> {r.otpLogin ? "Turn off mobile OTP" : "Turn on mobile OTP"}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem danger onSelect={() => remove(r)}><Trash2 /> Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Users" description="Staff accounts with their role, branch and sign-in method." actions={<Button onClick={() => setEditing("new")}><Plus /> New user</Button>} />
      <Card>
        <CardContent className="pt-4">
          <DataTable
            columns={columns}
            rows={db.staff}
            name="users"
            getRowId={(r) => r.id}
            searchPlaceholder="Search name, username, mobile, email, designation or branch…"
            rowClassName={(r) => (r.active ? undefined : "opacity-60")}
          />
        </CardContent>
      </Card>
      {editing && <UserDialog user={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {welcome && <WelcomeDialog user={welcome} onClose={() => setWelcome(null)} />}
      {pwFor && <SetPasswordDialog user={pwFor} onClose={() => setPwFor(null)} />}
    </>
  );
}

/** Admin: give a user a password (or reset a forgotten one). The default is a temporary password they must change. */
function SetPasswordDialog({ user, onClose }: { user: Staff; onClose: () => void }) {
  const setPassword = useAuth((s) => s.adminSetPassword);
  const [pw, setPw] = React.useState(() => generatePassword());
  const [temp, setTemp] = React.useState(true);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const handle = user.username ?? user.name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20);
  const problem = passwordProblem(pw, handle);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (problem) return setError(problem);
    setBusy(true);
    const r = await setPassword(user.id, pw, temp);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setDone(true);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Sign in: ${user.email || (useDB.getState().db?.staff.find((s) => s.id === user.id)?.username ?? handle)}
Password: ${pw}`);
      toast.success("Sign-in details copied");
    } catch {
      toast.error("Could not copy: select the password and copy it manually");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{user.auth ? "Reset password" : "Set password"} for {user.name}</DialogTitle>
            <DialogDescription>{done ? "Share these details with them privately. The password is not shown again." : "Give them a password to sign in with. Passwords are stored only as salted hashes."}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            {done ? (
              <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
                <p>Email: <b className="font-mono">{user.email || (user.username ?? handle)}</b></p>
                <p className="mt-1">Password: <b className="font-mono">{pw}</b></p>
                {temp && <p className="mt-2 text-xs text-muted-foreground">They will be asked to choose their own password at first sign-in.</p>}
              </div>
            ) : (
              <>
                <Field label="Password" required error={problem ?? undefined}>
                  <div className="flex gap-2">
                    <Input value={pw} onChange={(e) => { setPw(e.target.value); setError(""); }} className="font-mono" autoComplete="off" aria-invalid={!!problem} />
                    <Button type="button" variant="outline" size="icon" onClick={() => setPw(generatePassword())} aria-label="Generate a password"><Wand2 /></Button>
                  </div>
                </Field>
                <CheckboxField label="They must choose a new password at first sign-in" hint="Recommended when you are the one who made up the password." checked={temp} onCheckedChange={(v) => setTemp(v === true)} />
                {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
              </>
            )}
          </DialogBody>
          <DialogFooter>
            {done ? (
              <>
                <Button type="button" variant="outline" onClick={copy}><Copy /> Copy details</Button>
                <Button type="button" onClick={onClose}>Done</Button>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                <Button type="submit" loading={busy}>{user.auth ? "Reset password" : "Set password"}</Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function WelcomeDialog({ user, onClose }: { user: Staff; onClose: () => void }) {
  const db = useData();
  const note = welcomeNote(db, user);
  const stamp = () => run(() => useDB.getState().update((d) => markWelcome(d, user.id)));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${note.subject}\n\n${note.body}`);
      toast.success("Welcome note copied");
    } catch {
      return void toast.error("Could not copy: select the text and copy it manually");
    }
    stamp();
  };
  const mail = `mailto:${user.email ?? ""}?subject=${encodeURIComponent(note.subject)}&body=${encodeURIComponent(note.body)}`;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Welcome note for {user.name}</DialogTitle>
          <DialogDescription>
            {user.welcomeAt ? `Last prepared ${dshow(user.welcomeAt.slice(0, 10))}. ` : ""}This app does not send email itself: copy the note, or open it in your email app.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <pre className="whitespace-pre-wrap rounded-xl border border-border bg-muted/40 p-4 text-[13px] leading-6">{note.body}</pre>
          {!user.email && <p className="mt-3 text-xs text-warning">No email address on file: add one with Edit to prefill the recipient.</p>}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button variant="outline" onClick={copy}><Copy /> Copy note</Button>
          <Button asChild onClick={stamp}><a href={mail}><Mail /> Open in email</a></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UserDialog({ user, onClose }: { user?: Staff; onClose: () => void }) {
  const db = useData();
  const [f, setF] = React.useState<StaffInput>({
    name: user?.name ?? "", designation: user?.designation ?? db.designations[0] ?? "", role: user?.role ?? db.roles.find(([r]) => r !== "Admin")?.[0] ?? db.roles[0]?.[0] ?? "",
    branchId: user?.branchId ?? db.branches.find((b) => b.active)?.id ?? "", ctc: String(user?.ctc ?? 0), active: user?.active ?? true,
    username: user?.username ?? "", mobile: user?.mobile ?? "", email: user?.email ?? "",
  });
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const set = (k: keyof StaffInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = submitForm(() => useDB.getState().update((d) => (saveStaff(d, f, user?.id), true)), setErrors, "User saved");
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{user ? "Edit user" : "New user"}</DialogTitle>
            <DialogDescription>Staff member with the role that decides what they can open (see Roles &amp; Access).</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={errors.name} className="sm:col-span-2">
              <Input value={f.name} onChange={set("name")} aria-invalid={!!errors.name} autoFocus />
            </Field>
            <Field label="Username" error={errors.username} hint={f.username ? undefined : `Left blank: ${suggestUsername(db, f.name || "user", user?.id)}`}>
              <Input value={f.username} onChange={set("username")} aria-invalid={!!errors.username} autoCapitalize="none" />
            </Field>
            <Field label="Mobile" error={errors.mobile}>
              <Input value={f.mobile} onChange={set("mobile")} inputMode="tel" aria-invalid={!!errors.mobile} placeholder="10-digit number" />
            </Field>
            <Field label="Email" error={errors.email} className="sm:col-span-2">
              <Input type="email" value={f.email} onChange={set("email")} aria-invalid={!!errors.email} />
            </Field>
            <Field label="Designation" error={errors.designation}>
              <Select value={f.designation} onChange={set("designation")} placeholder="Select" aria-invalid={!!errors.designation} options={db.designations.map((v) => ({ value: v, label: v }))} />
            </Field>
            <Field label="Role" error={errors.role}>
              <Select value={f.role} onChange={set("role")} placeholder="Select" aria-invalid={!!errors.role} options={db.roles.map(([v, hint]) => ({ value: v, label: `${v} — ${hint}` }))} />
            </Field>
            <Field label="Branch" error={errors.branchId}>
              <Select value={f.branchId} onChange={set("branchId")} aria-invalid={!!errors.branchId} options={db.branches.filter((b) => b.active || b.id === user?.branchId).map((b) => ({ value: b.id, label: b.name }))} />
            </Field>
            <Field label="CTC (₹ / month)" error={errors.ctc}>
              <Input type="number" step="any" value={f.ctc} onChange={set("ctc")} aria-invalid={!!errors.ctc} />
            </Field>
            {user && (
              <CheckboxField className="sm:col-span-2" label="Active" hint="Inactive users stay on record but are hidden from new assignments." checked={f.active} onCheckedChange={(v) => setF({ ...f, active: v === true })} />
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
