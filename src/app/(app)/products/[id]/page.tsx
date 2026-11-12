"use client";

import { useParams } from "next/navigation";
import { ProductDetailPage } from "@/features/loan-extras/pages/product-detail-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <ProductDetailPage id={id} />;
}
