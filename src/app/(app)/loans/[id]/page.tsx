import { Suspense } from "react";
import { LoanDetailPage } from "@/features/loans/pages/loan-detail-page";

export default function Page() {
  return (
    <Suspense>
      <LoanDetailPage />
    </Suspense>
  );
}
