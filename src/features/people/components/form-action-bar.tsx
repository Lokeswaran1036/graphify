import * as React from "react";

/** Sticky bottom bar holding the primary and cancel buttons of a long form. */
export function FormActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
