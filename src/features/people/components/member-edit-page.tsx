"use client";

import { useParams } from "next/navigation";
import { memberOf } from "@/lib/engine";
import { useData } from "@/lib/store";
import { MemberForm } from "./member-form";
import { RecordNotFound } from "./record-not-found";

export function MemberEditPage() {
  const { id } = useParams<{ id: string }>();
  const m = memberOf(useData(), id);
  return m ? <MemberForm key={m.id} member={m} /> : <RecordNotFound what="Member" href="/members" />;
}
