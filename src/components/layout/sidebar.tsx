"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, Compass, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { findNav, HUB, type NavGroup } from "@/lib/nav";
import { visibleNav } from "@/lib/access";
import { useData } from "@/lib/store";
import { Tooltip } from "@/components/ui/menu";

const RECENT_KEY = "infinex.recent";
const ORB = 44; // rail orb size in px
const MIN_ORB = 28; // smallest orb when the window is short

/** Dock-style fisheye: icons near the pointer swell, like the macOS dock. Imperative so it never re-renders. */
function dockMagnify(root: HTMLElement, y: number | null) {
  root.querySelectorAll<HTMLElement>("[data-dock]").forEach((el) => {
    let k = 1;
    if (y !== null) {
      const r = el.getBoundingClientRect();
      const d = Math.abs(y - (r.top + r.height / 2));
      k = 1 + 0.42 * Math.exp(-((d / 52) ** 2));
    }
    el.style.setProperty("--k", k.toFixed(3));
  });
}

/** Sizes the rail icons so every module fits the available height: no scrollbar, ever. */
function useRailMetrics(count: number) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [m, setM] = React.useState({ orb: ORB, gap: 8, scroll: false });
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calc = () => {
      const avail = el.clientHeight - 8; // minus the py-1 padding
      let gap = 8;
      let orb = Math.floor((avail - gap * (count - 1)) / count);
      if (orb < 40) {
        gap = 4;
        orb = Math.floor((avail - gap * (count - 1)) / count);
      }
      const scroll = orb < MIN_ORB; // too short even for the smallest icons: let the rail scroll instead of clipping
      orb = Math.max(MIN_ORB, Math.min(ORB, orb));
      setM((p) => (p.orb === orb && p.gap === gap && p.scroll === scroll ? p : { orb, gap, scroll }));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count]);
  return [ref, m] as const;
}

/** Last few pages the user opened, newest first (kept in this browser only). */
function useRecents(pathname: string) {
  const [recent, setRecent] = React.useState<string[]>([]);
  React.useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load the recent pages saved in localStorage after mount
      setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"));
    } catch {
      /* optional */
    }
  }, []);
  React.useEffect(() => {
    const { item } = findNav(pathname);
    if (!item) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- record the page just opened
    setRecent((prev) => {
      const next = [item.href, ...prev.filter((h) => h !== item.href)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* optional */
      }
      return next;
    });
  }, [pathname]);
  return recent;
}

/* ------------------------------------------------------------------ snake
   The highlight moves like a snake: when the target changes, the head races to the new spot while the
   tail stays put (the body stretches across the gap), then the tail catches up and the body contracts. */
interface Seg {
  top: number;
  height: number;
}
interface SnakeState extends Seg {
  /** 0 = at rest, 1 = stretching (head leads), 2 = tail catching up */
  phase: 0 | 1 | 2;
  down: boolean;
}
const HEAD_MS = 200;
const TAIL_MS = 340;

function useSnake(target: Seg | null): SnakeState | null {
  const [s, setS] = React.useState<SnakeState | null>(target && { ...target, phase: 0, down: true });
  const prev = React.useRef<Seg | null>(target);
  const timer = React.useRef<number | undefined>(undefined);
  const t = target?.top;
  const h = target?.height;

  React.useEffect(() => {
    window.clearTimeout(timer.current);
    const from = prev.current;
    if (t === undefined || h === undefined) {
      prev.current = null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the animated indicator
      setS(null);
      return;
    }
    const to = { top: t, height: h };
    prev.current = to;
    if (!from || (from.top === to.top && from.height === to.height)) {
      setS({ ...to, phase: 0, down: true });
      return;
    }
    const down = to.top > from.top;
    const top = Math.min(from.top, to.top);
    const bottom = Math.max(from.top + from.height, to.top + to.height);
    setS({ top, height: bottom - top, phase: 1, down });
    timer.current = window.setTimeout(() => {
      setS({ ...to, phase: 2, down });
      timer.current = window.setTimeout(() => setS({ ...to, phase: 0, down }), TAIL_MS); // settled: drop the head glow
    }, HEAD_MS);
    return () => window.clearTimeout(timer.current);
  }, [t, h]);

  return s;
}

function snakeStyle(s: SnakeState): React.CSSProperties {
  const ms = s.phase === 1 ? HEAD_MS : TAIL_MS;
  const ease = s.phase === 1 ? "cubic-bezier(0.3, 0.9, 0.4, 1)" : "cubic-bezier(0.6, 0, 0.25, 1)";
  const moving = s.phase !== 0;
  return {
    top: s.top,
    height: s.height,
    transition: `top ${ms}ms ${ease}, height ${ms}ms ${ease}, background-color 200ms`,
    // while travelling, the head end glows brighter than the tail
    backgroundImage: moving ? `linear-gradient(${s.down ? "to bottom" : "to top"}, rgba(214,243,92,0.05), rgba(214,243,92,0.34))` : undefined,
  };
}

/**
 * Two floating glass layers: a slim rail of module orbs and a context panel that shows the pages of one module.
 * `collapsed` hides the panel (rail only); it then slides out on hover / focus.
 */
export function Sidebar({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
  onOpenSearch,
}: {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenSearch: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const active = findNav(pathname);
  const onHub = pathname === HUB.href;
  const recent = useRecents(pathname);

  const db = useData();
  const nav = React.useMemo(() => visibleNav(db), [db]);
  const [viewId, setViewId] = React.useState<string>(active.group?.id ?? nav[0].id);
  const [peek, setPeek] = React.useState(false);

  // the panel follows the page the user is on
  React.useEffect(() => {
    const g = findNav(pathname).group?.id;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the panel follows the current route
    if (g) setViewId(g);
  }, [pathname]);

  const view = nav.find((g) => g.id === viewId) ?? nav[0];
  const markerIndex = onHub ? 0 : Math.max(0, nav.findIndex((g) => g.id === active.group?.id)) + 1;
  const [railRef, rail] = useRailMetrics(nav.length + 1);
  const snake = useSnake({ top: markerIndex * (rail.orb + rail.gap), height: rail.orb });
  const showPanel = !collapsed || peek || mobileOpen;
  const floating = collapsed && !mobileOpen; // panel overlays the page instead of pushing it

  // phone drawer: Escape closes it and the page behind does not scroll
  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseMobile();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [mobileOpen, onCloseMobile]);

  const pick = (g: NavGroup) => {
    setViewId(g.id);
    if (collapsed && !mobileOpen) setPeek(true);
  };

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/65 backdrop-blur-sm lg:hidden" onClick={onCloseMobile} aria-hidden />}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex max-w-full transition-[transform,visibility] duration-200",
          "lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 lg:shrink-0",
          mobileOpen ? "translate-x-0" : "invisible -translate-x-full lg:visible",
        )}
        onMouseLeave={() => setPeek(false)}
        onKeyDown={(e) => e.key === "Escape" && setPeek(false)}
      >
        {/* ------------------------------------------------------------ rail */}
        <nav aria-label="Modules" className="relative z-10 flex h-full w-[68px] flex-col items-center border-r border-sidebar-border bg-sidebar py-4 max-lg:pt-[max(1rem,env(safe-area-inset-top))]">
          <Link href="/dashboard" onClick={onCloseMobile} aria-label="Infinex home" className="mb-4 block shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" className="w-9" />
          </Link>

          <div ref={railRef} style={{ gap: rail.gap }} className={cn("relative flex min-h-0 w-full flex-1 flex-col items-center py-1", rail.scroll && "overflow-y-auto [scrollbar-width:none]")} onMouseMove={(e) => dockMagnify(e.currentTarget, e.clientY)} onMouseLeave={(e) => dockMagnify(e.currentTarget, null)}>
            {snake && (
              <span
                aria-hidden
                data-snake="rail"
                className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-2xl border border-primary/30 bg-primary-soft shadow-[0_0_30px_-6px_rgba(214,243,92,0.7)]"
                style={{ ...snakeStyle(snake), width: rail.orb, marginTop: 4 }}
              />
            )}
            {snake && (
              <span
                aria-hidden
                className="pointer-events-none absolute right-0 w-[3px] rounded-l-full bg-primary shadow-[0_0_12px_rgba(214,243,92,0.8)]"
                style={{ ...snakeStyle(snake), marginTop: 4 }}
              />
            )}
            <Tooltip content="Dashboard hub" side="right">
              <Link href={HUB.href} onClick={onCloseMobile} aria-label={HUB.label} aria-current={onHub ? "page" : undefined} data-dock style={{ width: rail.orb, height: rail.orb }} className={cn(orb, onHub ? "text-primary" : "text-sidebar-muted hover:text-foreground")}>
                <Compass className="size-[19px]" />
              </Link>
            </Tooltip>
            {nav.map((g) => {
              const Icon = g.icon;
              const current = !onHub && active.group?.id === g.id;
              const viewing = viewId === g.id && !current;
              return (
                <Tooltip key={g.id} content={g.label} side="right">
                  <button
                    type="button"
                    aria-label={g.label}
                    aria-pressed={viewId === g.id && showPanel}
                    onMouseEnter={() => collapsed && !mobileOpen && pick(g)}
                    onFocus={() => collapsed && !mobileOpen && pick(g)}
                    onClick={() => {
                      pick(g);
                      if (collapsed && !mobileOpen) router.push(g.items[0].href);
                    }}
                    data-dock style={{ width: rail.orb, height: rail.orb }}
                    className={cn(orb, current ? "text-primary" : viewing ? "text-foreground ring-1 ring-foreground/15" : "text-sidebar-muted hover:text-foreground")}
                  >
                    <Icon className="size-[19px]" />
                  </button>
                </Tooltip>
              );
            })}
          </div>

          <div className="mt-2 flex shrink-0 flex-col items-center gap-1.5 border-t border-sidebar-border px-3 pt-2.5">
            <Tooltip content="Search  (Ctrl K)" side="right">
              <button type="button" onClick={onOpenSearch} aria-label="Search" className={cn(orbSmall, "text-sidebar-muted hover:bg-foreground/[0.07] hover:text-foreground")}>
                <Search className="size-[17px]" />
              </button>
            </Tooltip>
            <Tooltip content={collapsed ? "Pin the page list" : "Hide the page list"} side="right">
              <button
                type="button"
                onClick={() => {
                  setPeek(false);
                  onToggleCollapsed();
                }}
                aria-label={collapsed ? "Pin the page list" : "Hide the page list"}
                className={cn(orbSmall, "hidden text-sidebar-muted hover:bg-foreground/[0.07] hover:text-foreground lg:grid")}
              >
                {collapsed ? <PanelLeftOpen className="size-[17px]" /> : <PanelLeftClose className="size-[17px]" />}
              </button>
            </Tooltip>
          </div>
        </nav>

        {/* ----------------------------------------------------------- panel */}
        {showPanel && <ContextPanel view={view} activeHref={active.item?.href} recent={recent} floating={floating} onNavigate={onCloseMobile} />}
      </div>
    </>
  );
}

const orb =
  "relative z-10 grid shrink-0 origin-center scale-[var(--k,1)] place-items-center rounded-2xl transition-[color,scale] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70";
const orbSmall = "grid size-9 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70";

function ContextPanel({
  view,
  activeHref,
  recent,
  floating,
  onNavigate,
}: {
  view: NavGroup;
  activeHref?: string;
  recent: string[];
  floating: boolean;
  onNavigate: () => void;
}) {
  const db = useData();
  const [q, setQ] = React.useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the panel search when the panel changes
  React.useEffect(() => setQ(""), [view.id]);

  const needle = q.trim().toLowerCase();
  const items = needle ? view.items.filter((i) => (i.label + " " + i.description).toLowerCase().includes(needle)) : view.items;
  const all = React.useMemo(() => visibleNav(db).flatMap((g) => g.items.map((i) => ({ ...i, group: g }))), [db]);
  const recents = recent
    .map((h) => all.find((i) => i.href === h))
    .filter((i): i is (typeof all)[number] => !!i && i.href !== activeHref)
    .slice(0, 3);

  return (
    <aside
      aria-label={`${view.label} pages`}
      className={cn(
        "flex w-[min(268px,calc(100vw-68px))] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar animate-fade-in",
        floating && "absolute inset-y-0 left-[68px] z-30 shadow-[var(--shadow-pop)]",
      )}
    >
      <div className="px-5 pb-3 pt-5">
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-word.png" alt={db.company.name} className="logo-word-dark mb-5 h-auto w-28" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-word-light.png" alt={db.company.name} className="logo-word-light mb-5 hidden h-auto w-28" />
        </>
        <p className="eyebrow text-primary">Module</p>
        <div className="mt-1.5 flex items-end justify-between gap-2">
          <h2 className="text-[22px] font-extrabold leading-none tracking-[-0.035em]">{view.label}</h2>
          <span className="eyebrow pb-0.5 text-muted-foreground/70">{String(view.items.length).padStart(2, "0")}</span>
        </div>
      </div>

      {view.items.length > 6 && (
        <div className="px-4 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Filter ${view.label.toLowerCase()}…`}
              aria-label={`Filter ${view.label} pages`}
              className="h-9 w-full rounded-xl border border-foreground/10 bg-foreground/[0.03] pl-8 pr-3 text-[13px] outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary/50"
            />
          </div>
        </div>
      )}

      <nav className="relative flex-1 space-y-0.5 overflow-y-auto px-3 pb-3 pt-1" aria-label={view.label}>
        {items.length === 0 && <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">No pages match “{q}”.</p>}
        {items.map((it, i) => {
          const on = it.href === activeHref;
          return (
            <Link
              key={it.href}
              href={it.href}
              onClick={onNavigate}
              aria-current={on ? "page" : undefined}
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
                e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
              }}
              className={cn("group relative flex items-start gap-3 overflow-hidden rounded-xl px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60", on && "bg-primary-soft")}
            >
              {on && <span aria-hidden className="absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-full bg-primary shadow-[0_0_10px_rgba(214,243,92,0.9)]" />}
              {/* spotlight that follows the cursor */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                style={{ background: "radial-gradient(140px circle at var(--mx, 50%) var(--my, 50%), var(--primary-soft), transparent 70%)" }}
              />
              <span className={cn("eyebrow relative w-5 shrink-0 pt-[3px] !text-[10px] tabular transition-colors", on ? "text-primary" : "text-muted-foreground/60 group-hover:text-primary")}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="relative min-w-0 flex-1">
                <span className={cn("block truncate text-[13.5px] font-semibold tracking-[-0.01em] transition-colors", on ? "text-primary" : "text-foreground/90 group-hover:text-foreground")}>{it.label}</span>
                {/* description unfolds on hover / for the current page */}
                <span className={cn("grid transition-[grid-template-rows,opacity] duration-200 ease-out", on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-focus-visible:grid-rows-[1fr] group-focus-visible:opacity-100")}>
                  <span className="overflow-hidden">
                    <span className="block truncate pt-0.5 text-[11.5px] text-muted-foreground">{it.description}</span>
                  </span>
                </span>
              </span>
              <ArrowUpRight className={cn("relative mt-0.5 size-3.5 shrink-0 -translate-x-1 text-primary opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100", on && "translate-x-0 opacity-100")} />
            </Link>
          );
        })}
      </nav>

      {recents.length > 0 && !needle && (
        <div className="border-t border-foreground/10 px-3 py-3">
          <p className="eyebrow mb-1.5 px-2 text-muted-foreground/80">Recent</p>
          {recents.map((r) => (
            <Link key={r.href} href={r.href} onClick={onNavigate} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground">
              <r.group.icon className="size-3.5 shrink-0" />
              <span className="truncate">{r.label}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-foreground/10 px-5 py-3">
        <span className="eyebrow !text-[10px] text-muted-foreground">{db.company.code}</span>
        <span className="truncate text-xs text-muted-foreground">{db.branches[0]?.name}</span>
      </div>
    </aside>
  );
}
