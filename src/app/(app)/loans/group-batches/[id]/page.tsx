"use client";

import { useParams } from "next/navigation";
import { BatchDetailPage } from "@/features/loan-extras/pages/batch-detail-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <BatchDetailPage id={id} />;
}
