"use client";

import * as React from "react";
import { CalendarClock, X } from "lucide-react";
import { useData, useDB } from "@/lib/store";
import { run } from "@/lib/actions";
import { daysBetween, dshow } from "@/lib/utils";
import { setAutoBusinessDate, setBusinessDate } from "@/features/admin/lib";
import { autoBusinessDate, localIso } from "@/lib/domain/business-date";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";

/** A clock that re-renders every `ms` (default 30s). Client-only: pages render after the data has loaded. */
export function useNow(ms = 30000): Date {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}

/**
 * A welcome that shows only for the first `ms` after the browser page loaded (opening the app or refreshing),
 * then goes away. Moving between pages inside the app does not bring it back, because the clock starts at page load.
 * `dismiss` closes it early. `endsAt` is the moment it will disappear.
 */
export function useWelcome(ms = 20000): { show: boolean; dismiss: () => void; endsAt: number } {
  const origin = typeof performance !== "undefined" ? performance.timeOrigin : 0;
  const endsAt = origin + ms;
  const [show, setShow] = React.useState(() => Date.now() < endsAt);
  React.useEffect(() => {
    const left = endsAt - Date.now();
    if (left <= 0) return;
    const t = window.setTimeout(() => setShow(false), left);
    return () => window.clearTimeout(t);
  }, [endsAt]);
  return { show, dismiss: () => setShow(false), endsAt };
}

export { localIso };

export function greetingFor(d: Date): string {
  const h = d.getHours();
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  if (h >= 17 && h < 21) return "Good evening";
  return "Working late";
}

const DAY = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
const DAY_SHORT = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const TIME = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

/** "Thursday, 12 Nov 2026 · 3:42 pm", updating live. `short` drops the year for tight screens. */
export function LiveStamp({ short }: { short?: boolean }) {
  const now = useNow();
  return (
    <span className="tabular whitespace-nowrap">
      {(short ? DAY_SHORT : DAY).format(now)} · {TIME.format(now).toLowerCase()}
    </span>
  );
}

/** The temporary welcome line: today's live date and time. It folds away on its own (see `useWelcome`). */
export function LiveIntro() {
  return (
    <div className="text-[13px] font-medium text-foreground/80 sm:text-sm">
      <LiveStamp />
    </div>
  );
}

/** The permanent line under the heading: what the page covers, and the date the figures follow. */
export function DashboardScope({ what }: { what: string }) {
  const db = useData();
  const now = useNow();
  const same = db.businessDate === localIso(now);
  return (
    <>
      {what} · {same ? "as of today" : <>as of business date <b className="font-semibold text-foreground/80">{dshow(db.businessDate)}</b></>}
    </>
  );
}

/**
 * Shown only when the business date (which drives every figure, due date and new entry) is not today's real date.
 * Offers a one-tap move to today, or the settings page for a day-by-day roll.
 */
export function BusinessDateNotice() {
  const db = useData();
  const confirm = useConfirm();
  const now = useNow(60000);
  const [hidden, setHidden] = React.useState(false);
  const today = localIso(now);
  const gap = daysBetween(db.businessDate, today);
  if (hidden || gap === 0 || autoBusinessDate(db)) return null; // automatic mode keeps the date current by itself

  const ahead = gap < 0; // business date is later than today
  const days = Math.abs(gap);
  const set = async () => {
    const ok = await confirm({
      title: `Set the business date to ${dshow(today)}?`,
      description: ahead
        ? `This moves the business date back ${days} day${days === 1 ? "" : "s"}. It can only go back as far as the latest recorded activity.`
        : `This moves the business date forward ${days} day${days === 1 ? "" : "s"}. Dues, overdue days and every dashboard are recalculated as of ${dshow(today)}; instalments that fell due in between will show as overdue.`,
      confirmLabel: "Set to today",
    });
    if (ok) run(() => useDB.getState().update((d) => setBusinessDate(d, today)), `Business date is now ${dshow(today)}`);
  };

  return (
    <div role="status" className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm">
      <CalendarClock className="size-5 shrink-0 text-warning" />
      <p className="min-w-0 flex-1 basis-60 leading-snug">
        <b>Business date is {dshow(db.businessDate)}</b>, but today is {dshow(today)} ({days} day{days === 1 ? "" : "s"} {ahead ? "ahead" : "behind"}). Figures, dues and new entries follow the business date.
      </p>
      <div className="actions-row flex items-center gap-2">
        <Button size="sm" onClick={set}>Set to today</Button>
        <Button size="sm" variant="outline" onClick={() => run(() => useDB.getState().update((d) => setAutoBusinessDate(d, true)), "Business date now follows today automatically")}>Follow automatically</Button>
      </div>
      <button type="button" onClick={() => setHidden(true)} aria-label="Dismiss until next visit" className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-foreground/[0.06]">
        <X className="size-4" />
      </button>
    </div>
  );
}
