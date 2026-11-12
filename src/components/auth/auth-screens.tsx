"use client";

import * as React from "react";
import { ArrowBigUp, Eye, EyeOff, Lock, ShieldCheck, Info, TriangleAlert } from "lucide-react";
import { ThemeToggle } from "@/components/theme";
import { useData } from "@/lib/store";
import { findByLogin, useAuth } from "@/lib/auth-store";
import { cryptoAvailable, human, lockRemainingMs, passwordProblem, usernameKey } from "@/lib/auth";

const LAST_USER_KEY = "infinex.lastUser";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";

/** Full-screen frame shared by every sign-in screen. */
function Frame({ title, subtitle, children, footer }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      {/* soft colour behind the glass card */}
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 size-[28rem] rounded-full bg-primary/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-24 size-[26rem] rounded-full bg-primary/10 blur-3xl" />
      <div className="absolute right-3 top-3 sm:right-5 sm:top-5"><ThemeToggle /></div>
      <div className="relative w-full max-w-[26rem]">
        <div className="mb-6 flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-mark.png" alt="" className="h-10 w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-word.png" alt="Infinex" className="logo-word-dark w-36" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-word-light.png" alt="Infinex" className="logo-word-light hidden w-36" />
        </div>
        <div className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-pop)] sm:p-8">
          <h1 className="text-xl font-extrabold tracking-[-0.03em]">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[13.5px] leading-5 text-muted-foreground">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
        {footer && <div className="mt-4 text-center text-xs leading-5 text-muted-foreground">{footer}</div>}
      </div>
    </main>
  );
}

/** Translucent "glass" primary button for the sign-in screens. */
const GLASS =
  "w-full border border-primary/50 bg-primary/55 text-foreground backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_8px_24px_-10px_color-mix(in_srgb,var(--primary)_80%,transparent)] hover:bg-primary/70 active:scale-[0.99]";

function PasswordInput({ id, value, onChange, autoComplete, placeholder, invalid, autoFocus }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string; invalid?: boolean; autoFocus?: boolean }) {
  const [show, setShow] = React.useState(false);
  const [caps, setCaps] = React.useState(false);
  const track = (e: React.KeyboardEvent) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
    <div>
      <div className="relative">
        <Input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={track} onKeyUp={track} onBlur={() => setCaps(false)} autoComplete={autoComplete} placeholder={placeholder} aria-invalid={invalid} autoFocus={autoFocus} className="pr-11" />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground">
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {caps && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-warning" role="status">
          <ArrowBigUp className="size-3.5" /> Caps Lock is on
        </p>
      )}
    </div>
  );
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] leading-5 text-danger">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

const SecureNote = () => (cryptoAvailable() ? null : <ErrorBox>Sign-in needs a secure page. Open the app on localhost or over HTTPS.</ErrorBox>);

/* ------------------------------------------------------------------ sign in */
export function LoginScreen() {
  const db = useData();
  const login = useAuth((s) => s.login);
  // remembered username (never the password); this screen only renders after the data has loaded in the browser
  const [username, setUsername] = React.useState(() => {
    try {
      return localStorage.getItem(LAST_USER_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(true);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [help, setHelp] = React.useState(false);
  const [now, setNow] = React.useState(() => Date.now());

  // live count-down while the typed account is locked
  const typed = findByLogin(db, usernameKey(username));
  const lockLeft = lockRemainingMs(typed?.auth, now);
  React.useEffect(() => {
    if (!lockLeft) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [lockLeft > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || lockLeft > 0) return;
    setBusy(true);
    setError("");
    const r = await login(username, password);
    setBusy(false);
    if (r.ok) {
      try {
        if (remember) localStorage.setItem(LAST_USER_KEY, username.trim());
        else localStorage.removeItem(LAST_USER_KEY);
      } catch {
        /* storage blocked */
      }
    } else {
      setError(r.error);
      setPassword("");
      setNow(Date.now());
      document.getElementById("login-password")?.focus();
    }
  };

  return (
    <Frame
      title="Sign in"
      subtitle={`Welcome back to ${db.company.name}. Sign in with your email and password.`}
      footer={
<>© {new Date().getFullYear()} {db.company.name}. All rights reserved.</>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <SecureNote />
        <Field label="Email" required>
          <Input id="login-username" type="text" inputMode="email" placeholder="you@company.com" value={username} onChange={(e) => { setUsername(e.target.value); setError(""); }} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus={!username} aria-invalid={!!error} />
        </Field>
        <Field label="Password" required>
          <PasswordInput id="login-password" value={password} onChange={setPassword} autoComplete="current-password" invalid={!!error} />
        </Field>
        {lockLeft > 0 ? (
          <ErrorBox>This account is locked after too many wrong passwords. You can try again in {human(lockLeft)}.</ErrorBox>
        ) : (
          error && <ErrorBox>{error}</ErrorBox>
        )}
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-[var(--primary)]" />
            Remember me
          </label>
          <button type="button" onClick={() => setHelp((h) => !h)} aria-expanded={help} className="font-medium text-primary hover:underline">
            Forgot password?
          </button>
        </div>
        {help && (
          <div className="flex gap-2.5 rounded-xl border border-border bg-muted/40 p-3 text-[13px] leading-5 text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" />
            <p>
              Passwords cannot be recovered, only replaced. Ask an <b className="text-foreground">Admin</b> to open <b className="text-foreground">Users → ⋯ → Reset password</b>. You will get a temporary password and choose your own at sign-in.
            </p>
          </div>
        )}
        <Button type="submit" size="lg" className={GLASS} loading={busy} disabled={lockLeft > 0}>
          <Lock /> Sign in
        </Button>
      </form>
    </Frame>
  );
}

/* ------------------------------------------------------------------ first-time setup */
export function SetupScreen() {
  const db = useData();
  const setupAdmin = useAuth((s) => s.setupAdmin);
  const admins = db.staff.filter((s) => s.role === "Admin");
  const [staffId, setStaffId] = React.useState(admins[0]?.id ?? "");
  const [pw, setPw] = React.useState("");
  const [pw2, setPw2] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const chosen = admins.find((a) => a.id === staffId);
  const handle = chosen?.username ?? chosen?.name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20) ?? "";
  const problem = pw ? passwordProblem(pw, handle) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!chosen) return setError("There is no Admin account to set up");
    if (problem || !pw) return setError(problem ?? "Choose a password");
    if (pw !== pw2) return setError("The two passwords do not match");
    setBusy(true);
    const r = await setupAdmin(staffId, pw);
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  return (
    <Frame
      title="Set up your Admin sign-in"
      subtitle="First time here. Choose a password for the Admin account. There is no default password, so nobody can sign in until you do this."
      footer="Other people get their own username and password later, under Users → Set password."
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <SecureNote />
        {admins.length > 1 && (
          <Field label="Admin account">
            <Select value={staffId} onValueChange={setStaffId} options={admins.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
        )}
        <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm">
          <ShieldCheck className="size-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{chosen?.name ?? "—"}</p>
            <p className="truncate text-xs text-muted-foreground">Sign in with: <b className="text-foreground">{chosen?.email || handle}</b> · Role: Admin</p>
          </div>
        </div>
        <Field label="New password" required error={problem ?? undefined} hint="At least 8 characters with a letter and a number.">
          <PasswordInput id="setup-pw" value={pw} onChange={(v) => { setPw(v); setError(""); }} autoComplete="new-password" invalid={!!problem} autoFocus />
        </Field>
        <Field label="Confirm password" required>
          <PasswordInput id="setup-pw2" value={pw2} onChange={(v) => { setPw2(v); setError(""); }} autoComplete="new-password" />
        </Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" size="lg" className={GLASS} loading={busy}>
          Create password and continue
        </Button>
      </form>
    </Frame>
  );
}

/* ------------------------------------------------------------------ forced change after a temporary password */
export function ForcedChangeScreen() {
  const db = useData();
  const staffId = useAuth((s) => s.staffId);
  const complete = useAuth((s) => s.completeForcedChange);
  const signOut = useAuth((s) => s.signOut);
  const me = db.staff.find((s) => s.id === staffId);
  const [pw, setPw] = React.useState("");
  const [pw2, setPw2] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const problem = pw ? passwordProblem(pw, me?.username ?? me?.name ?? "") : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (problem || !pw) return setError(problem ?? "Choose a password");
    if (pw !== pw2) return setError("The two passwords do not match");
    setBusy(true);
    const r = await complete(pw);
    setBusy(false);
    if (!r.ok) setError(r.error);
  };

  return (
    <Frame title="Choose a new password" subtitle={`Hello ${me?.name ?? ""}. You signed in with a temporary password, so pick your own before continuing.`}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="New password" required error={problem ?? undefined} hint="At least 8 characters with a letter and a number.">
          <PasswordInput id="force-pw" value={pw} onChange={(v) => { setPw(v); setError(""); }} autoComplete="new-password" invalid={!!problem} autoFocus />
        </Field>
        <Field label="Confirm password" required>
          <PasswordInput id="force-pw2" value={pw2} onChange={(v) => { setPw2(v); setError(""); }} autoComplete="new-password" />
        </Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={signOut}>Sign out</Button>
          <Button type="submit" className={GLASS + " flex-1"} loading={busy}>Save and continue</Button>
        </div>
      </form>
    </Frame>
  );
}
