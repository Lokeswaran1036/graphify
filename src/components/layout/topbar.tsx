"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { findNav, HUB } from "@/lib/nav";
import { useData } from "@/lib/store";
import { cn, dshow } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/menu";
import { ThemeToggle } from "@/components/theme";
import { can } from "@/lib/permissions";
import { UserMenu } from "./user-menu";

/** Pages reached from the bottom bar: no back arrow there. */
const ROOT_PAGES = new Set(["/dashboard", "/hub", "/loans", "/collection", "/members"]);

export function Topbar({ onOpenSearch }: { onOpenSearch: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const db = useData();
  const canNew = can(db, "loan.create");
  const atRoot = ROOT_PAGES.has(pathname); // the four tab destinations and the dashboard have nothing to go back to
  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push("/dashboard"); // opened directly (no history): fall back to the dashboard
  };
  const { group, item } = findNav(pathname);
  const backButton = (
    <button
      type="button"
      onClick={goBack}
      aria-label="Go back"
      title="Back"
      className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground/[0.06] text-foreground transition-colors hover:bg-primary-soft hover:text-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 pointer-coarse:size-10"
    >
      <ChevronLeft className="size-[18px]" />
    </button>
  );
  const isMac = typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2.5 border-b border-foreground/[0.07] bg-background/75 px-3 pt-[env(safe-area-inset-top)] shadow-[0_1px_0_0_color-mix(in_srgb,var(--primary)_14%,transparent)] backdrop-blur-2xl sm:h-16 sm:gap-3 sm:px-4 md:px-8">
      {/* phones and tablets: small brand mark with the name underneath; the bottom bar's Menu tab opens the launcher */}
      <Link href="/dashboard" aria-label="Infinex home" className={cn("flex shrink-0 flex-col items-center gap-1 leading-none lg:hidden", !atRoot && "max-[339px]:hidden")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-mark.png" alt="" className="h-[18px] w-auto" />
        {/* the real wordmark (same dotted lettering and yellow dot); a black-letter copy is swapped in for the light theme */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-word.png" alt="Infinex" className="logo-word-dark w-[72px] max-[359px]:w-[60px]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-word-light.png" alt="Infinex" className="logo-word-light hidden w-[72px] max-[359px]:w-[60px]" />
      </Link>

      {/* phones: current page title instead of the full breadcrumb */}
      <div className="flex min-w-0 flex-1 items-center gap-1 border-l border-foreground/10 pl-2 sm:hidden">
        {!atRoot && backButton}
        <div className="min-w-0 leading-tight">
          <p className="eyebrow truncate !text-[9px] !tracking-[0.16em] text-primary">{pathname === HUB.href ? "Hub" : (group?.label ?? "Infinex")}</p>
          <p className="truncate text-[15px] font-bold tracking-tight">{pathname === HUB.href ? HUB.label : (item?.label ?? "Infinex")}</p>
        </div>
      </div>

      <nav aria-label="Breadcrumb" className="hidden min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-sm sm:flex">
        {!atRoot && backButton}
        {pathname === HUB.href ? (
          <span className="font-medium">{HUB.label}</span>
        ) : (
          <>
            {group ? (
              <Link href={group.items[0].href} className="shrink-0 text-muted-foreground transition-colors hover:text-primary">
                {group.label}
              </Link>
            ) : (
              <span className="text-muted-foreground">Infinex</span>
            )}
            {item && (
              <>
                <ChevronRight className="size-3.5 text-muted-foreground/50" />
                <Link href={item.href} aria-current="page" className="truncate font-medium hover:text-primary">
                  {item.label}
                </Link>
              </>
            )}
          </>
        )}
      </nav>

      <div className="flex shrink-0 items-center gap-2 max-[359px]:gap-1.5 sm:ml-auto sm:gap-2.5">
        <button
          type="button"
          onClick={onOpenSearch}
          className="group hidden h-9 w-64 items-center gap-2 rounded-xl border border-input bg-foreground/[0.03] px-3 text-sm text-muted-foreground transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20 md:flex md:w-40 lg:w-44 xl:w-56 2xl:w-72"
          aria-label="Search"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="eyebrow rounded-md border border-border bg-foreground/[0.04] px-1.5 py-0.5 !text-[10px] !tracking-wider">{isMac ? "⌘" : "Ctrl"} K</kbd>
        </button>
        <Button variant="outline" size="icon" className="md:hidden max-[359px]:size-8" onClick={onOpenSearch} aria-label="Search">
          <Search />
        </Button>

        <Tooltip content="Business date: change it in Settings">
          <Link
            href="/settings"
            className="eyebrow hidden h-9 items-center gap-2.5 whitespace-nowrap rounded-full border border-border bg-foreground/[0.03] px-3.5 text-foreground/90 transition-colors hover:border-primary/40 2xl:inline-flex"
          >
            <span className="live-dot size-1.5 rounded-full bg-primary" />
            {dshow(db.businessDate)}
          </Link>
        </Tooltip>

        {canNew && (
          <>
        {/* tablets and up: labelled button; phones: compact one so New loan is always one tap away */}
        <Button asChild className="hidden sm:inline-flex" aria-label="New loan" title="New loan">
          <Link href="/loans/new">
            <Plus /> New loan
          </Link>
        </Button>
        <Button asChild size="sm" className="sm:hidden max-[359px]:h-8 max-[359px]:px-2" aria-label="New loan" title="New loan">
          <Link href="/loans/new">
            <Plus /> <span className="min-[480px]:hidden max-[359px]:hidden">Loan</span>
            <span className="max-[479px]:hidden">New loan</span>
          </Link>
        </Button>
          </>
        )}

        <span className="hidden sm:inline-flex"><ThemeToggle /></span>

        <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
        <UserMenu />
      </div>
    </header>
  );
}
