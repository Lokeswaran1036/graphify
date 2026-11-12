"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { BanknoteArrowDown, BanknoteArrowUp, CornerDownLeft, HandCoins, Landmark, Search, UserPlus, UserRound, UsersRound } from "lucide-react";
import { visibleNav } from "@/lib/access";
import { useData } from "@/lib/store";
import { memberName } from "@/lib/engine";
import { inr } from "@/lib/utils";

const ACTIONS = [
  { label: "New MFI loan", href: "/loans/new", icon: Landmark },
  { label: "Add member", href: "/members/new", icon: UserPlus },
  { label: "Create group", href: "/groups/new", icon: UsersRound },
  { label: "Collect EMIs", href: "/collection", icon: HandCoins },
  { label: "Receipt voucher", href: "/voucher/receipt", icon: BanknoteArrowDown }, // money in
  { label: "Payment voucher", href: "/voucher/payment", icon: BanknoteArrowUp }, // money out
];

/** Precise matching: every typed word must appear; names that start with / contain the whole query rank higher. */
function rank(value: string, search: string) {
  const v = value.toLowerCase();
  const q = search.toLowerCase().trim();
  if (!q) return 1;
  if (!q.split(/\s+/).every((w) => v.includes(w))) return 0;
  return v.startsWith(q) ? 3 : v.includes(q) ? 2 : 1;
}

/** Global search (Ctrl/⌘ + K): pages, quick actions, members, loans and groups. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const db = useData();
  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const item =
    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground aria-selected:bg-primary-soft aria-selected:text-primary [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground aria-selected:[&_svg]:text-primary";
  const heading = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground";

  return (
    <Command.Dialog
      open={open}
      onOpenChange={onOpenChange}
      label="Search"
      filter={rank}
      overlayClassName="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm"
      contentClassName="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-pop)] animate-pop-in"
    >
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-4 text-muted-foreground" />
        <Command.Input placeholder="Search pages, members, loans, groups…" className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">Esc</kbd>
      </div>
      <Command.List className="max-h-[56vh] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-10 text-center text-sm text-muted-foreground">No results found.</Command.Empty>

        <Command.Group heading="Quick actions" className={heading}>
          {ACTIONS.map((a) => (
            <Command.Item key={a.href} value={`${a.label} action`} onSelect={() => go(a.href)} className={item}>
              <a.icon /> {a.label}
            </Command.Item>
          ))}
        </Command.Group>

        <Command.Group heading="Go to" className={heading}>
          {visibleNav(db).flatMap((g) =>
            g.items.map((it) => (
              <Command.Item key={it.href} value={`${it.label} ${it.description} ${g.label}`} onSelect={() => go(it.href)} className={item}>
                <g.icon />
                <span className="font-medium">{it.label}</span>
                <span className="ml-auto truncate pl-4 text-xs text-muted-foreground">{it.description}</span>
              </Command.Item>
            )),
          )}
        </Command.Group>

        {db.members.length > 0 && (
          <Command.Group heading="Members" className={heading}>
            {db.members.map((m) => (
              <Command.Item key={m.id} value={`${m.name} member ${m.code} ${m.mobile}`} onSelect={() => go(`/members/${m.id}`)} className={item}>
                <UserRound />
                <span className="font-medium">{m.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {m.code} · {m.mobile}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {db.loans.length > 0 && (
          <Command.Group heading="Loans" className={heading}>
            {db.loans.map((l) => (
              <Command.Item key={l.id} value={`${l.no} loan ${memberName(db, l.memberId)}`} onSelect={() => go(`/loans/${l.id}`)} className={item}>
                <Landmark />
                <span className="font-medium">{l.no}</span>
                <span className="ml-auto truncate pl-4 text-xs text-muted-foreground">
                  {memberName(db, l.memberId)} · {inr(l.amount)} · {l.status}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {db.groups.length > 0 && (
          <Command.Group heading="Groups" className={heading}>
            {db.groups.map((g) => (
              <Command.Item key={g.id} value={`${g.name} group ${g.code}`} onSelect={() => go(`/groups/${g.id}`)} className={item}>
                <UsersRound />
                <span className="font-medium">{g.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">{g.code}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
      <div className="flex items-center gap-4 border-t border-border bg-muted/50 px-4 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><kbd className="rounded border border-border bg-card px-1">↑</kbd><kbd className="rounded border border-border bg-card px-1">↓</kbd> navigate</span>
        <span className="inline-flex items-center gap-1"><CornerDownLeft className="size-3" /> open</span>
      </div>
    </Command.Dialog>
  );
}
