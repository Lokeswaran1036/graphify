"use client";

import { useParams } from "next/navigation";
import { BranchFormPage } from "@/features/admin/branch-form-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <BranchFormPage branchId={id} />;
}
