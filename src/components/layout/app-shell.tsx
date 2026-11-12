"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { STORAGE_KEY, useDB } from "@/lib/store";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { findNav, HUB } from "@/lib/nav";
import { canAccess } from "@/lib/access";
import { localIso, syncTarget } from "@/lib/domain/business-date";
import { dshow } from "@/lib/utils";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-store";
import { SESSION_KEY, readSession } from "@/lib/auth";
import { ForcedChangeScreen, LoginScreen, SetupScreen } from "@/components/auth/auth-screens";
import { Skeleton } from "@/components/ui/feedback";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command-palette";
import { MobileTabBar } from "./mobile-nav";
import { MobileMenu } from "./mobile-menu";

const COLLAPSE_KEY = "infinex.sidebar.collapsed";

/** Application frame: sidebar, top bar, content area and global search. Renders children only once data has loaded. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useDB((s) => s.hydrated);
  const authStatus = useAuth((s) => s.status);
  const staffId = useAuth((s) => s.staffId);
  const mustChange = useDB((s) => !!s.db?.staff.find((x) => x.id === staffId)?.auth?.mustChange);
  const company = useDB((s) => s.db?.company.name);
  const pathname = usePathname();
  const blocked = useDB((s) => (s.db ? !canAccess(s.db, pathname) : false));
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);

  React.useEffect(() => {
    useDB.getState().hydrate();
    try {
      const saved = localStorage.getItem(COLLAPSE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved sidebar state from localStorage after mount
      setCollapsed(saved === null ? window.innerWidth < 1280 : saved === "1");
    } catch {
      /* preference is optional */
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- close the mobile menu when the route changes
  React.useEffect(() => setMobileOpen(false), [pathname]);

  // once the data is loaded, decide between first-time setup, sign-in and the app
  React.useEffect(() => {
    if (hydrated) useAuth.getState().init();
  }, [hydrated]);

  // signing out (or in) in another tab applies here too
  React.useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      // another tab changed the data or the sign-in: take its version first so this tab never acts on stale data
      if (e.key === STORAGE_KEY) useDB.getState().syncFromStorage();
      if (e.key === SESSION_KEY) {
        useDB.getState().syncFromStorage();
        useAuth.getState().init();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // the business date follows the calendar (unless set to manual): check every minute, so it rolls over at midnight
  React.useEffect(() => {
    const id = window.setInterval(() => {
      if (useAuth.getState().status === "in" && !readSession()) {
        useAuth.getState().signOut(); // the sign-in expired
        toast.info("Your session expired. Please sign in again.");
      }
      const st = useDB.getState();
      if (!st.db) return;
      const to = syncTarget(st.db, localIso(new Date()));
      if (!to) return;
      st.update((d) => {
        d.businessDate = to;
      });
      toast.info(`New day: business date is now ${dshow(to)}`);
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  // browser tab title follows the page
  React.useEffect(() => {
    if (!company) return;
    const label = pathname === HUB.href ? HUB.label : findNav(pathname).item?.label;
    document.title = label ? `${label} · ${company}` : company;
  }, [pathname, company]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });

  if (!hydrated || authStatus === "loading") return <ShellSkeleton />;
  if (authStatus === "setup") return <SetupScreen />;
  if (authStatus === "out") return <LoginScreen />;
  if (mustChange) return <ForcedChangeScreen />;

  return (
    <div className="flex min-h-dvh">
      <a href="#content" className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} mobileOpen={false} onCloseMobile={() => setMobileOpen(false)} onOpenSearch={() => setSearchOpen(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenSearch={() => setSearchOpen(true)} />
        <main id="content" className="flex-1 px-4 py-5 pb-[calc(var(--tabbar-h)+1.5rem)] sm:py-6 md:px-8 md:py-8 lg:pb-8">
          <div key={pathname} className="mx-auto w-full max-w-[1440px] animate-fade-in 2xl:max-w-[1600px]">
            {blocked ? <AccessDenied /> : children}
          </div>
        </main>
      </div>
      <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} onOpenSearch={() => setSearchOpen(true)} />
      <MobileTabBar onOpenMenu={() => setMobileOpen(true)} menuOpen={mobileOpen} />
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}

function AccessDenied() {
  const role = useDB((s) => s.db?.user.role);
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-[var(--shadow-card)]">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-danger-soft text-danger"><ShieldAlert className="size-6" /></span>
      <h1 className="mt-4 text-xl font-bold tracking-tight">You don&apos;t have access to this page</h1>
      <p className="mt-2 text-sm text-muted-foreground">The {role ?? "current"} role has no permission for it. Ask an administrator to allow it under Administration → Roles &amp; Access.</p>
      <Link href="/dashboard" className="mt-5 inline-flex h-10 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground">Back to dashboard</Link>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true" aria-label="Loading">
      <div className="hidden w-[272px] shrink-0 flex-col items-center gap-4 bg-sidebar p-6 lg:flex">
        <Skeleton className="size-14 rounded-xl bg-foreground/10" />
        <Skeleton className="h-6 w-36 bg-foreground/10" />
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-full bg-foreground/[0.06]" />
        ))}
      </div>
      <div className="flex-1">
        <div className="h-16 border-b border-border bg-card" />
        <div className="space-y-4 p-8">
          <Skeleton className="h-8 w-60" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      </div>
    </div>
  );
}
