"use client";

import { useParams } from "next/navigation";
import { DocumentEditorPage } from "@/features/hr/people-ops/components/document-editor-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <DocumentEditorPage id={id} />;
}
