"use client";

import { useEffect } from "react";
import { useData, useDB } from "@/lib/store";
import type { DB } from "@/lib/types";
import { ensureGold, hasGold } from "./engine";

/** Returns the database once the gold collection exists (creating the seed lazily on first visit), otherwise null. */
export function useGoldDB(): DB | null {
  const db = useData();
  const ready = hasGold(db);
  useEffect(() => {
    if (!ready) useDB.getState().update((d) => void ensureGold(d));
  }, [ready]);
  return ready ? db : null;
}
