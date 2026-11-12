import { toast } from "sonner";

/**
 * Runs a data change and reports the outcome to the user.
 * Engine functions throw `Error` with a user-readable message when input is invalid; this turns that into an error toast
 * and returns `undefined`, so callers can simply `if (!res) return;`.
 *
 *   const pay = run(() => useDB.getState().update((d) => recordPayment(d, loan(d), input)), "Payment recorded");
 */
export function run<R>(fn: () => R, success?: string): R | undefined {
  try {
    const r = fn();
    if (success) toast.success(success);
    return r;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    return undefined;
  }
}
