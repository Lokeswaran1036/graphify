"use client";

import { Suspense } from "react";
import { LedgerPage } from "@/features/finance/ledger-page";

export default function Page() {
  return (
    <Suspense>
      <LedgerPage />
    </Suspense>
  );
}
