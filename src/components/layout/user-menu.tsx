"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, KeyRound, LogOut, Moon, RotateCcw, Settings, Sun, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth-store";
import { passwordProblem } from "@/lib/auth";
import { setTheme, useTheme } from "@/components/theme";
import { toast } from "sonner";
import { useDB, useData } from "@/lib/store";
import { initials } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menu";
import { useConfirm } from "@/components/ui/confirm";

export function UserMenu() {
  const db = useData();
  const confirm = useConfirm();
  const theme = useTheme();
  const [profile, setProfile] = React.useState(false);
  const [pwOpen, setPwOpen] = React.useState(false);
  const email = db.user.email || db.company.email;

  const reset = async () => {
    const ok = await confirm({
      title: "Reset all data?",
      description: "This restores the demo data set. Everything you have entered will be removed and cannot be recovered.",
      confirmLabel: "Reset data",
      tone: "danger",
    });
    if (ok) {
      useDB.getState().reset();
      useAuth.getState().init(); // the demo data has no passwords, so first-time setup comes back
      toast.success("Demo data restored");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20" aria-label="Account menu">
            <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{initials(db.user.name)}</span>
            <span className="hidden text-left leading-tight 2xl:block">
              <span className="block text-[13px] font-medium">{db.user.name}</span>
              <span className="block text-xs text-muted-foreground">{db.user.role}</span>
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground 2xl:block" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <div className="flex items-center gap-3 px-2.5 pb-2.5 pt-2">
            <span className="grid size-10 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{initials(db.user.name)}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{db.user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{email}</p>
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setProfile(true)}>
            <UserRound /> My profile
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/settings">
              <Settings /> Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setPwOpen(true)}>
            <KeyRound /> Change password
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <Sun /> : <Moon />} {theme === "dark" ? "Light theme" : "Dark theme"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => useAuth.getState().signOut()}>
            <LogOut /> Sign out
          </DropdownMenuItem>
          {db.user.role === "Admin" && (
            <DropdownMenuItem danger onSelect={reset}>
              <RotateCcw /> Reset demo data
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ProfileDialog open={profile} onOpenChange={setProfile} />
      {pwOpen && <ChangePasswordDialog onClose={() => setPwOpen(false)} />}
    </>
  );
}

function ProfileDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const db = useData();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [err, setErr] = React.useState<{ name?: string; email?: string }>({});

  React.useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- refill the profile form each time the dialog opens
      setName(db.user.name);
      setEmail(db.user.email || db.company.email || "");
      setErr({});
    }
  }, [open, db.user.name, db.user.email, db.company.email]);

  const save = () => {
    const n = name.trim();
    const em = email.trim();
    const e: typeof err = {};
    if (!n) e.name = "Name is required";
    if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) e.email = "Enter a valid email address";
    if (db.staff.some((s) => s.name !== db.user.name && s.name.toLowerCase() === n.toLowerCase())) e.name = "Another staff member already has this name";
    setErr(e);
    if (Object.keys(e).length) return;
    useDB.getState().update((d) => {
      const me = d.staff.find((s) => s.name === d.user.name);
      if (me) {
        me.name = n;
        me.email = em;
      }
      d.user.name = n;
      d.user.email = em;
    });
    onOpenChange(false);
    toast.success("Profile updated");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>My profile</DialogTitle>
          <DialogDescription>Your role is set by an administrator under Users.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Field label="Full name" required error={err.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-invalid={!!err.name} autoFocus />
          </Field>
          <Field label="Email" error={err.email}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err.email} />
          </Field>
          <Field label="Role">
            <Input value={db.user.role} disabled />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save}>Save changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const db = useData();
  const change = useAuth((s) => s.changeOwnPassword);
  const me = db.staff.find((s) => s.name === db.user.name);
  const [cur, setCur] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [pw2, setPw2] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const problem = pw ? passwordProblem(pw, me?.username ?? me?.name ?? "") : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!cur) return setError("Enter your current password");
    if (problem || !pw) return setError(problem ?? "Choose a new password");
    if (pw !== pw2) return setError("The two new passwords do not match");
    setBusy(true);
    const r = await change(cur, pw);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    toast.success("Password changed");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>Choose a password only you know.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <Field label="Current password" required>
              <Input type="password" value={cur} onChange={(e) => { setCur(e.target.value); setError(""); }} autoComplete="current-password" autoFocus />
            </Field>
            <Field label="New password" required error={problem ?? undefined} hint="At least 8 characters with a letter and a number.">
              <Input type="password" value={pw} onChange={(e) => { setPw(e.target.value); setError(""); }} autoComplete="new-password" aria-invalid={!!problem} />
            </Field>
            <Field label="Confirm new password" required>
              <Input type="password" value={pw2} onChange={(e) => { setPw2(e.target.value); setError(""); }} autoComplete="new-password" />
            </Field>
            {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Change password</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
