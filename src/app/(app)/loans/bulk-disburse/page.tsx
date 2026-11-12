import { Suspense } from "react";
import { BulkDisbursePage } from "@/features/loans/pages/bulk-disburse-page";

export default function Page() {
  return (
    <Suspense>
      <BulkDisbursePage />
    </Suspense>
  );
}
