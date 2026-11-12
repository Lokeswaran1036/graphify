"use client";

import { useParams } from "next/navigation";
import { SchemeFormPage } from "@/features/loan-extras/pages/scheme-form-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <SchemeFormPage id={id} />;
}
