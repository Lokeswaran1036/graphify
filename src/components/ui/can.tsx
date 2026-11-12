"use client";

import * as React from "react";
import { useData } from "@/lib/store";
import { can, type Permission } from "@/lib/permissions";

/** Shows its children only when the signed-in role may do this (the action itself is also checked when it is saved). */
export function Can({ perm, children }: { perm: Permission; children: React.ReactNode }) {
  const db = useData();
  return can(db, perm) ? <>{children}</> : null;
}
