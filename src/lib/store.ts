"use client";

import { create } from "zustand";
import { produce } from "immer";
import { toast } from "sonner";
import type { DB } from "./types";
import { createSeed, normalizeDB } from "./seed";
import { syncTarget, localIso } from "./domain/business-date";
import { scopedView } from "./domain/branch-scope";
import { dshow } from "./utils";

export const STORAGE_KEY = "infinex.db.v1";

interface Store {
  db: DB | null;
  hydrated: boolean;
  /** ISO timestamp of the last successful save, shown in the status area. */
  savedAt: string | null;
  hydrate: () => void;
  /**
   * Applies an edit to the data atomically. The callback receives a mutable draft; if it throws
   * (validation failed), nothing is changed or saved. Returns whatever the callback returns.
   */
  update: <R>(fn: (draft: DB) => R) => R;
  /** Takes over data saved by another tab (does not save it again). */
  syncFromStorage: () => void;
  /** Restores the demo data set. */
  reset: () => void;
}

/** Moves the business date to today's date when the company lets it follow the calendar. Returns what changed. */
function followCalendar(db: DB): { from: string; to: string } | null {
  const to = syncTarget(db, localIso(new Date()));
  if (!to) return null;
  const from = db.businessDate;
  db.businessDate = to;
  return { from, to };
}

function persist(db: DB): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return true;
  } catch {
    toast.error("Your changes could not be saved: browser storage is full or blocked.");
    return false;
  }
}

export const useDB = create<Store>((set, get) => ({
  db: null,
  hydrated: false,
  savedAt: null,
  hydrate: () => {
    if (get().hydrated) return;
    let raw: unknown = null;
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      raw = s ? JSON.parse(s) : null;
    } catch {
      raw = null; // unreadable saved data: start from the demo set rather than a blank screen
    }
    const db = raw ? normalizeDB(raw) : createSeed();
    const moved = followCalendar(db);
    persist(db);
    set({ db, hydrated: true, savedAt: new Date().toISOString() });
    if (moved) toast.info(`Business date set to today, ${dshow(moved.to)}`, { description: `It was ${dshow(moved.from)}. Switch to manual in Accounting Policy to control it yourself.` });
  },
  update: (fn) => {
    const cur = get().db;
    if (!cur) throw new Error("Data is not loaded yet");
    let result!: ReturnType<typeof fn>;
    const next = produce(cur, (draft) => {
      result = fn(draft as DB);
    });
    if (next !== cur) {
      const ok = persist(next);
      set({ db: next, savedAt: ok ? new Date().toISOString() : get().savedAt });
    }
    return result;
  },
  syncFromStorage: () => {
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      if (s) set({ db: normalizeDB(JSON.parse(s)) });
    } catch {
      /* unreadable: keep what this tab has */
    }
  },
  reset: () => {
    const db = createSeed();
    followCalendar(db);
    persist(db);
    set({ db, savedAt: new Date().toISOString() });
  },
}));

/** Read the loaded database inside the app shell (guaranteed non-null below <AppShell>). */
export function useData(): DB {
  const db = useDB((s) => s.db);
  if (!db) throw new Error("useData must be used inside the app shell");
  return scopedView(db); // non-Admin users see only their branch (see branch-scope.ts)
}
