import { run } from "@/lib/actions";
import { useDB } from "@/lib/store";
import type { DB } from "@/lib/types";

/** Runs an atomic write and reports success (false when validation threw; the error toast is already shown). */
export function commit(fn: (d: DB) => void, success?: string): boolean {
  return (
    run(() => {
      useDB.getState().update(fn);
      return true;
    }, success) === true
  );
}
