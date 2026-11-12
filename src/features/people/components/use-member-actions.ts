"use client";

import { toast } from "sonner";
import { useConfirm } from "@/components/ui/confirm";
import { run } from "@/lib/actions";
import { useDB } from "@/lib/store";
import type { Member } from "@/lib/types";
import { deleteMember, memberDeleteBlocker, toggleMemberActive } from "../lib/members";

/** Activate / deactivate / delete behaviour shared by the registry and the Customer-360 page. */
export function useMemberActions() {
  const confirm = useConfirm();

  const toggleActive = (m: Member) => {
    const res = run(() => useDB.getState().update((d) => ({ ...toggleMemberActive(d, m.id) })));
    if (res) toast.success(`${res.name} ${res.active ? "activated" : "marked inactive"}`);
  };

  /** Returns true when the member was deleted. */
  const remove = async (m: Member): Promise<boolean> => {
    const why = memberDeleteBlocker(useDB.getState().db!, m);
    if (why) {
      toast.error(why);
      return false;
    }
    if (!(await confirm({ title: `Delete ${m.name}?`, description: "This cannot be undone.", confirmLabel: "Delete", tone: "danger" }))) return false;
    return (
      run(() => useDB.getState().update((d) => {
        deleteMember(d, m.id);
        return true;
      }), "Member deleted") === true
    );
  };

  return { toggleActive, remove };
}
