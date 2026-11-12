import { cn, initials } from "@/lib/utils";
import type { Member } from "@/lib/types";

/** Round member photo, or initials when no photo is stored. */
export function MemberAvatar({ member, className }: { member: Pick<Member, "name" | "photo">; className?: string }) {
  return member.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={member.photo} alt="" className={cn("size-8 shrink-0 rounded-full object-cover", className)} />
  ) : (
    <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary", className)}>
      {initials(member.name)}
    </span>
  );
}
