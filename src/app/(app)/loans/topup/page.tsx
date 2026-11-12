import { Suspense } from "react";
import { TopupPage } from "@/features/loan-extras/pages/topup-page";

export default function Page() {
  return (
    <Suspense>
      <TopupPage />
    </Suspense>
  );
}
