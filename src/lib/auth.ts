/* Sign-in building blocks: salted password hashing (PBKDF2-SHA256), password rules, lockout and the session record.
   This app has no server, so these checks run in the browser. They stop casual and shared-screen access and give every
   user their own role; they are not a substitute for server-side authentication (see APP-GUIDE.md). */
import type { Staff } from "./types";

export const PBKDF2_ITERATIONS = 150_000;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MS = 5 * 60 * 1000;
export const SESSION_KEY = "infinex.session";
export const SESSION_HOURS = 12;

/* ------------------------------------------------------------------ hashing */
const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const cryptoAvailable = () => typeof crypto !== "undefined" && !!crypto.subtle;

async function derive(password: string, salt: Uint8Array, iter: number): Promise<string> {
  if (!cryptoAvailable()) throw new Error("Sign-in needs a secure page: open the app on localhost or over HTTPS");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: iter }, key, 256);
  return b64(bits);
}

export type PasswordRecord = NonNullable<Staff["auth"]>;

/** A new salted hash for `password` (the password itself is never stored). */
export async function makePasswordRecord(password: string, mustChange = false): Promise<PasswordRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return { salt: b64(salt), hash, iter: PBKDF2_ITERATIONS, mustChange, failed: 0, lockedUntil: 0, changedAt: new Date().toISOString() };
}

/** Constant-time comparison of the derived hash. */
export async function checkPassword(password: string, rec: PasswordRecord): Promise<boolean> {
  const got = await derive(password, unb64(rec.salt), rec.iter);
  if (got.length !== rec.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ rec.hash.charCodeAt(i);
  return diff === 0;
}

/* ------------------------------------------------------------------ rules */
/** The first problem with a new password, or null when it is acceptable. */
export function passwordProblem(password: string, username = ""): string | null {
  if (password.length < 8) return "Use at least 8 characters";
  if (password.length > 72) return "Use at most 72 characters";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Include at least one letter and one number";
  if (username && password.toLowerCase().includes(username.toLowerCase())) return "The password must not contain the username";
  if (/^(.)\1+$/.test(password)) return "Choose a less repetitive password";
  return null;
}

/** A readable temporary password (no look-alike characters), e.g. "Tiger-4827-Maple". */
export function generatePassword(): string {
  const words = ["Tiger", "Maple", "River", "Cedar", "Falcon", "Orchid", "Harbor", "Lotus", "Comet", "Willow", "Amber", "Coral"];
  const pick = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  const num = String(1000 + pick(9000));
  return `${words[pick(words.length)]}-${num}-${words[pick(words.length)]}`;
}

export const lockRemainingMs = (rec?: PasswordRecord, now = Date.now()) => Math.max(0, (rec?.lockedUntil ?? 0) - now);

/** "5 minutes", "1 minute", "40 seconds". */
export function human(ms: number): string {
  const s = Math.ceil(ms / 1000);
  if (s >= 60) {
    const m = Math.ceil(s / 60);
    return `${m} minute${m === 1 ? "" : "s"}`;
  }
  return `${s} second${s === 1 ? "" : "s"}`;
}

export const usernameKey = (s: string) => s.trim().toLowerCase();

/* ------------------------------------------------------------------ session */
export interface Session {
  staffId: string;
  at: number;
  exp: number;
}

export function readSession(now = Date.now()): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (!s || typeof s.staffId !== "string" || typeof s.exp !== "number" || s.exp <= now) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function writeSession(staffId: string, now = Date.now()): Session {
  const s: Session = { staffId, at: now, exp: now + SESSION_HOURS * 3600 * 1000 };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: the session lasts until the page closes */
  }
  return s;
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}
