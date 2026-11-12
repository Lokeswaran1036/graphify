import { Suspense } from "react";
import { PayPage } from "@/features/loans/pages/pay-page";

export default function Page() {
  return (
    <Suspense>
      <PayPage />
    </Suspense>
  );
}
