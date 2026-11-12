"use client";

import { CheckCircle2, Printer } from "lucide-react";
import type { Payment } from "@/lib/types";
import { useData } from "@/lib/store";
import { printDocument } from "@/lib/print";
import { inr2 } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { KV } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { receiptHtml } from "../lib/documents";

/** Confirmation shown after a payment or foreclosure, with a printable receipt. */
export function ReceiptDialog({ payment, loanNo, title = "Payment recorded", onClose }: { payment: Payment | null; loanNo: string; title?: string; onClose: () => void }) {
  const db = useData();
  return (
    <Dialog open={!!payment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        {payment && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><CheckCircle2 className="size-5 text-success" /> {title}</DialogTitle>
              <DialogDescription>Receipt {payment.receipt}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <KV label="Loan">{loanNo}</KV>
              <KV label="Principal">{inr2(payment.principal)}</KV>
              <KV label="Interest">{inr2(payment.interest)}</KV>
              <KV label="Penalty / charge">{inr2(payment.penalty)}</KV>
              <KV label="Total received" className="mt-1 border-t border-border pt-2.5"><span className="text-base text-success">{inr2(payment.total)}</span></KV>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => printDocument(db, `Receipt ${payment.receipt}`, receiptHtml(db, payment, loanNo))}><Printer /> Print receipt</Button>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
