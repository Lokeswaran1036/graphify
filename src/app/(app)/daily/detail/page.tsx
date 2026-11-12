import { Suspense } from "react";
import { DailyDetailPage } from "@/features/insights/components/daily";

export default function Page() {
  return (
    <Suspense>
      <DailyDetailPage />
    </Suspense>
  );
}
