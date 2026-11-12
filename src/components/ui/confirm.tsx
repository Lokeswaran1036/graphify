"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";

export interface ConfirmOptions {
  title?: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for destructive actions (delete, void, reset). */
  tone?: "default" | "danger";
}

type Resolver = (ok: boolean) => void;
const Ctx = React.createContext<((o: ConfirmOptions) => Promise<boolean>) | null>(null);

/** Promise-based confirmation: `if (await confirm({ title: "Delete?", tone: "danger" })) …` */
export function useConfirm() {
  const fn = React.useContext(Ctx);
  if (!fn) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return fn;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<(ConfirmOptions & { open: boolean }) | null>(null);
  const resolver = React.useRef<Resolver | null>(null);

  const confirm = React.useCallback((o: ConfirmOptions) => {
    resolver.current?.(false); // a newer dialog replaces an unanswered one
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setState({ ...o, open: true });
    });
  }, []);

  const close = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setState((s) => (s ? { ...s, open: false } : s));
  };

  const danger = state?.tone === "danger";
  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Dialog open={!!state?.open} onOpenChange={(o) => !o && close(false)}>
        <DialogContent size="sm" hideClose>
          <DialogHeader className="pr-6">
            <div className="flex items-start gap-3">
              {danger && (
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
                  <AlertTriangle className="size-4" />
                </span>
              )}
              <div>
                <DialogTitle>{state?.title ?? "Are you sure?"}</DialogTitle>
                {state?.description && <DialogDescription className="mt-1">{state.description}</DialogDescription>}
              </div>
            </div>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => close(false)}>
              {state?.cancelLabel ?? "Cancel"}
            </Button>
            <Button variant={danger ? "destructive" : "default"} onClick={() => close(true)} autoFocus>
              {state?.confirmLabel ?? "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
