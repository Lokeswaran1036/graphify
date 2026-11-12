"use client";

import { create } from "zustand";
import { useDB } from "./store";
import type { DB, Staff } from "./types";
import {
  LOCK_MS, MAX_FAILED_ATTEMPTS, checkPassword, clearSession, human, lockRemainingMs, makePasswordRecord, passwordProblem, readSession, usernameKey, writeSession,
} from "./auth";

export type AuthStatus = "loading" | "setup" | "out" | "in";

interface AuthState {
  status: AuthStatus;
  staffId: string | null;
  /** Decides which screen to show: first-time setup, sign-in, or the app. Call after the data has loaded. */
  init: () => void;
  login: (username: string, password: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** First run only: sets the password of an Admin and signs in. */
  setupAdmin: (staffId: string, password: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  signOut: () => void;
  changeOwnPassword: (current: string, next: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** After a temporary password: choose a new one. */
  completeForcedChange: (next: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Admin: set or reset someone's password (optionally forcing a change at next sign-in). */
  adminSetPassword: (staffId: string, password: string, mustChange: boolean) => Promise<{ ok: true } | { ok: false; error: string }>;
}

const fail = (error: string) => ({ ok: false as const, error });
const db = () => useDB.getState().db as DB;
const staffOf = (id: string | null) => db().staff.find((s) => s.id === id);

/** Makes the signed-in staff member the app's current user (their name and role drive audit trails and access). */
function applyUser(d: DB, id: string) {
  const s = d.staff.find((x) => x.id === id);
  if (!s) return;
  d.user = { name: s.name, role: s.role, email: s.email || d.company.email };
  s.lastLogin = new Date().toISOString();
}

/** Finds a user by email or username (case-insensitive). */
export const findByLogin = (d: DB, key: string) =>
  d.staff.find((x) => !!x.email && usernameKey(x.email) === key) ?? d.staff.find((x) => !!x.username && usernameKey(x.username) === key);

export const hasAnyPassword = (d: DB) => d.staff.some((s) => !!s.auth);

function ensureUsername(d: DB, s: Staff) {
  if (s.username) return;
  const base = s.name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20) || "user";
  let u = base;
  for (let n = 2; d.staff.some((x) => x.id !== s.id && x.username === u); n++) u = base + n;
  s.username = u;
}

export const useAuth = create<AuthState>((set, get) => ({
  status: "loading",
  staffId: null,

  init: () => {
    const d = db();
    if (!d) return;
    if (!hasAnyPassword(d)) return set({ status: "setup", staffId: null });
    const sess = readSession();
    const s = sess && d.staff.find((x) => x.id === sess.staffId);
    if (s && s.active && s.auth) {
      useDB.getState().update((x) => applyUser(x, s.id));
      return set({ status: "in", staffId: s.id });
    }
    clearSession();
    set({ status: "out", staffId: null });
  },

  login: async (username, password) => {
    const key = usernameKey(username);
    if (!key || !password) return fail("Enter your username and password");
    // the sign-in name is the email address or the username
    const s = findByLogin(db(), key);
    if (!s || !s.auth) {
      // do the same amount of work as a real check so timing does not reveal which usernames exist
      await makePasswordRecord(password).catch(() => undefined);
      return fail("Invalid username or password");
    }
    const left = lockRemainingMs(s.auth);
    if (left > 0) return fail(`Too many failed attempts. Try again in ${human(left)}.`);

    let ok: boolean;
    try {
      ok = await checkPassword(password, s.auth);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Could not check the password");
    }
    if (!ok) {
      let msg = "Invalid username or password";
      useDB.getState().update((d) => {
        const t = d.staff.find((x) => x.id === s.id);
        if (!t?.auth) return;
        t.auth.failed = (t.auth.failed ?? 0) + 1;
        if (t.auth.failed >= MAX_FAILED_ATTEMPTS) {
          t.auth.failed = 0;
          t.auth.lockedUntil = Date.now() + LOCK_MS;
          msg = `Too many failed attempts. This account is locked for ${human(LOCK_MS)}.`;
        } else {
          const rem = MAX_FAILED_ATTEMPTS - t.auth.failed;
          msg = `Invalid username or password (${rem} attempt${rem === 1 ? "" : "s"} left)`;
        }
      });
      return fail(msg);
    }
    if (!s.active) return fail("This account is disabled. Ask an administrator.");

    useDB.getState().update((d) => {
      const t = d.staff.find((x) => x.id === s.id);
      if (t?.auth) {
        t.auth.failed = 0;
        t.auth.lockedUntil = 0;
      }
      applyUser(d, s.id);
    });
    writeSession(s.id);
    set({ status: "in", staffId: s.id });
    return { ok: true };
  },

  setupAdmin: async (staffId, password) => {
    const d0 = db();
    if (hasAnyPassword(d0)) return fail("Setup is already done. Sign in instead.");
    const s = d0.staff.find((x) => x.id === staffId && x.role === "Admin");
    if (!s) return fail("Choose an Admin account");
    const bad = passwordProblem(password, s.username ?? s.name);
    if (bad) return fail(bad);
    let rec;
    try {
      rec = await makePasswordRecord(password, false);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Could not set the password");
    }
    useDB.getState().update((d) => {
      const t = d.staff.find((x) => x.id === staffId);
      if (!t) return;
      ensureUsername(d, t);
      t.auth = rec;
      t.active = true;
      applyUser(d, t.id);
    });
    writeSession(staffId);
    set({ status: "in", staffId });
    return { ok: true };
  },

  signOut: () => {
    clearSession();
    set({ status: "out", staffId: null });
  },

  changeOwnPassword: async (current, next) => {
    const s = staffOf(get().staffId);
    if (!s?.auth) return fail("You are not signed in");
    if (!(await checkPassword(current, s.auth).catch(() => false))) return fail("The current password is not correct");
    const bad = passwordProblem(next, s.username ?? s.name);
    if (bad) return fail(bad);
    if (await checkPassword(next, s.auth)) return fail("Choose a password different from the current one");
    const rec = await makePasswordRecord(next, false);
    useDB.getState().update((d) => {
      const t = d.staff.find((x) => x.id === s.id);
      if (t) t.auth = rec;
    });
    return { ok: true };
  },

  completeForcedChange: async (next) => {
    const s = staffOf(get().staffId);
    if (!s?.auth) return fail("You are not signed in");
    const bad = passwordProblem(next, s.username ?? s.name);
    if (bad) return fail(bad);
    if (await checkPassword(next, s.auth)) return fail("Choose a password different from the temporary one");
    const rec = await makePasswordRecord(next, false);
    useDB.getState().update((d) => {
      const t = d.staff.find((x) => x.id === s.id);
      if (t) t.auth = rec;
    });
    return { ok: true };
  },

  adminSetPassword: async (staffId, password, mustChange) => {
    const me = staffOf(get().staffId);
    if (!me || me.role !== "Admin") return fail("Only an Admin can set passwords");
    const s = staffOf(staffId);
    if (!s) return fail("User not found");
    const bad = passwordProblem(password, s.username ?? s.name);
    if (bad) return fail(bad);
    const rec = await makePasswordRecord(password, mustChange);
    useDB.getState().update((d) => {
      const t = d.staff.find((x) => x.id === staffId);
      if (!t) return;
      ensureUsername(d, t);
      t.auth = rec;
    });
    return { ok: true };
  },
}));
