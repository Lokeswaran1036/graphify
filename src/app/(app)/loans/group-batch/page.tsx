import { Suspense } from "react";
import { GroupBatchPage } from "@/features/loan-extras/pages/group-batch-page";

export default function Page() {
  return (
    <Suspense>
      <GroupBatchPage />
    </Suspense>
  );
}
