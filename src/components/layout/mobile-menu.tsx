"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ChevronDown, Compass, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { findNav, HUB } from "@/lib/nav";
import { visibleNav } from "@/lib/access";
import { useData } from "@/lib/store";
import { ThemeToggle } from "@/components/theme";

/**
 * Phone launcher: a full-screen grid of module tiles. Tap a tile and its pages unfold right under that row,
 * like a folder on a phone home screen. Replaces the desktop sidebar drawer on small screens.
 */
export function MobileMenu({ open, onClose, onOpenSearch }: { open: boolean; onClose: () => void; onOpenSearch: () => void }) {
  // mounted fresh on every open, so it always starts with the current module unfolded
  return open ? <Launcher onClose={onClose} onOpenSearch={onOpenSearch} /> : null;
}

function Launcher({ onClose, onOpenSearch }: { onClose: () => void; onOpenSearch: () => void }) {
  const pathname = usePathname();
  const db = useData();
  const NAV = React.useMemo(() => visibleNav(db), [db]);
  const active = findNav(pathname);
  const [openId, setOpenId] = React.useState<string | null>(active.group?.id ?? null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const tiles = [{ id: "__hub", label: "Hub", icon: Compass, count: 0 }, ...NAV.map((g) => ({ id: g.id, label: g.label, icon: g.icon, count: g.items.length }))];
  const rows: (typeof tiles)[] = [];
  for (let i = 0; i < tiles.length; i += 3) rows.push(tiles.slice(i, i + 3));

  return (
    <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex animate-slide-up flex-col bg-background lg:hidden">
      <div className="flex items-center gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* brand: small icon with the real wordmark (same lettering, yellow dot) underneath; a black-letter copy is used on the light theme */}
        <div className="flex shrink-0 flex-col items-center gap-1 leading-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-mark.png" alt="" className="h-[22px] w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-word.png" alt="Infinex" className="logo-word-dark w-[88px]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-word-light.png" alt="Infinex" className="logo-word-light hidden w-[88px]" />
        </div>
        <p className="eyebrow min-w-0 flex-1 truncate pl-1 text-primary">Menu</p>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSearch();
          }}
          aria-label="Search"
          className="grid size-11 place-items-center rounded-full border border-border bg-foreground/[0.04] text-foreground"
        >
          <Search className="size-[18px]" />
        </button>
        <button type="button" onClick={onClose} aria-label="Close menu" className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground">
          <X className="size-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <div className="space-y-3">
          {rows.map((row, ri) => {
            const group = NAV.find((g) => g.id === openId && row.some((t) => t.id === g.id));
            return (
              <React.Fragment key={ri}>
                <div className="grid grid-cols-3 gap-3">
                  {row.map((t) => {
                    const Icon = t.icon;
                    const here = t.id === "__hub" ? pathname === HUB.href : active.group?.id === t.id;
                    const isOpen = openId === t.id;
                    const cls = cn(
                      "relative flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border p-2 text-center transition-all active:scale-95",
                      isOpen ? "border-primary/60 bg-primary-soft" : "border-border bg-card",
                    );
                    const inner = (
                      <>
                        <span className={cn("grid size-11 place-items-center rounded-2xl", here || isOpen ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-foreground")}>
                          <Icon className="size-[21px]" />
                        </span>
                        <span className="w-full truncate text-[12.5px] font-semibold leading-none">{t.label}</span>
                        {t.count > 0 && <span className="eyebrow -mt-1 !text-[9px] text-muted-foreground">{t.count} pages</span>}
                        {t.count > 0 && <ChevronDown className={cn("absolute bottom-1.5 right-2 size-3.5 text-muted-foreground transition-transform", isOpen && "rotate-180 text-primary")} />}
                        {here && <i aria-hidden className="absolute right-3 top-3 size-2 rounded-full bg-primary shadow-[0_0_8px_rgba(214,243,92,0.9)]" />}
                      </>
                    );
                    return t.id === "__hub" ? (
                      <Link key={t.id} href={HUB.href} onClick={onClose} className={cls}>
                        {inner}
                      </Link>
                    ) : (
                      <button key={t.id} type="button" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : t.id)} className={cls}>
                        {inner}
                      </button>
                    );
                  })}
                </div>

                {group && (
                  <nav aria-label={group.label} className="animate-fade-in overflow-hidden rounded-3xl border border-primary/30 bg-card">
                    <p className="eyebrow border-b border-border px-4 py-2.5 text-primary">{group.label}</p>
                    <ul>
                      {group.items.map((it) => {
                        const on = it.href === active.item?.href;
                        return (
                          <li key={it.href} className="border-b border-border/70 last:border-b-0">
                            <Link href={it.href} onClick={onClose} aria-current={on ? "page" : undefined} className={cn("flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors active:bg-primary-soft", on && "bg-primary-soft")}>
                              <span className="min-w-0 flex-1">
                                <span className={cn("block truncate text-[14.5px] font-semibold", on && "text-primary")}>{it.label}</span>
                                <span className="block truncate text-xs text-muted-foreground">{it.description}</span>
                              </span>
                              <ArrowUpRight className={cn("size-4 shrink-0", on ? "text-primary" : "text-muted-foreground/60")} />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </nav>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{db.user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{db.user.role}</p>
        </div>
        <ThemeToggle />
      </div>
    </div>
  );
}
