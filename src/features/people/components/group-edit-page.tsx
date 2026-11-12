"use client";

import { useParams } from "next/navigation";
import { useData } from "@/lib/store";
import { GroupForm } from "./group-form";
import { RecordNotFound } from "./record-not-found";

export function GroupEditPage() {
  const { id } = useParams<{ id: string }>();
  const g = useData().groups.find((x) => x.id === id);
  return g ? <GroupForm key={g.id} group={g} /> : <RecordNotFound what="Group" href="/groups" />;
}
