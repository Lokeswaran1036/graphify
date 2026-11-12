"use client";

import { useParams } from "next/navigation";
import { ProductFormPage } from "@/features/loan-extras/pages/product-form-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <ProductFormPage id={id} />;
}
