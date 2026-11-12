"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HandCoins, Landmark, LayoutDashboard, LayoutGrid, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/loans", label: "Loans", icon: Landmark },
  { href: "/collection", label: "Collect", icon: HandCoins },
  { href: "/members", label: "Members", icon: UserRound },
] as const;

/**
 * Phone / tablet bottom navigation: a floating glass dock.
 * Four everyday destinations, with the full menu as a raised centre button. The active destination gets
 * a soft pill behind its icon. The dock floats clear of the screen edge and respects the home-indicator inset.
 */
export function MobileTabBar({ onOpenMenu, menuOpen }: { onOpenMenu: () => void; menuOpen: boolean }) {
  const pathname = usePathname();
  const inTab = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const menuActive = menuOpen || !TABS.some((t) => inTab(t.href)); // on any page outside the four tabs, Menu is the current section

  const renderTab = (t: (typeof TABS)[number]) => {
    const on = inTab(t.href);
    const Icon = t.icon;
    return (
      <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={cn(item, on ? "text-primary" : "text-muted-foreground active:text-foreground")}>
        <span className={cn("grid h-8 w-[3.25rem] place-items-center max-[379px]:h-7 max-[379px]:w-11 rounded-full transition-all duration-200", on ? "bg-primary-soft shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--primary)_35%,transparent)]" : "")}>
          <Icon className={cn("size-[21px] max-[379px]:size-5 transition-transform duration-200", on && "scale-110")} />
        </span>
        <span className="leading-none">{t.label}</span>
      </Link>
    );
  };

  return (
    <nav aria-label="Quick navigation" className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 max-[379px]:px-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] lg:hidden">
      <div className="pointer-events-auto mx-auto grid max-w-md grid-cols-5 items-end rounded-[1.75rem] border border-foreground/10 bg-background/80 px-1 pb-1.5 pt-1.5 max-[379px]:px-0.5 max-[379px]:pb-1 max-[379px]:pt-1 shadow-[var(--shadow-pop)] backdrop-blur-2xl">
        {TABS.slice(0, 2).map(renderTab)}

        {/* centre: the full menu, raised out of the dock */}
        <button type="button" onClick={onOpenMenu} aria-label="Open full menu" aria-expanded={menuOpen} className={cn(item, "-mt-6 gap-1 max-[379px]:-mt-5", menuActive ? "text-primary" : "text-muted-foreground")}>
          <span
            className={cn(
              "grid size-14 max-[379px]:size-12 place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-200 active:scale-95",
              "shadow-[0_10px_24px_-8px_rgba(214,243,92,0.75),0_0_0_5px_var(--background)]",
              menuActive && "ring-2 ring-foreground/20",
            )}
          >
            <LayoutGrid className="size-6" />
          </span>
          <span className="leading-none">Menu</span>
        </button>

        {TABS.slice(2).map(renderTab)}
      </div>
    </nav>
  );
}

const item = "relative flex min-w-0 flex-col items-center gap-1 rounded-2xl pb-0.5 pt-0.5 text-[10.5px] max-[379px]:text-[9.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
