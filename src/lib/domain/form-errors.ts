import { toast } from "sonner";

/** An error that belongs to one form field, so the form can show it beside the control. */
export class FieldError extends Error {
  constructor(public field: string, message: string) {
    super(message);
  }
}

export type FieldErrors = Record<string, string>;

/**
 * Runs a data change for a form: on success returns the result; on failure records the message
 * under its field (when it has one) and also reports it as a toast. Returns `undefined` on failure.
 */
export function submitForm<R>(fn: () => R, setErrors: (e: FieldErrors) => void, success?: string): R | undefined {
  try {
    const r = fn();
    setErrors({});
    if (success) toast.success(success);
    return r;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Something went wrong. Please try again.";
    setErrors(e instanceof FieldError ? { [e.field]: message } : {});
    toast.error(message);
    return undefined;
  }
}
