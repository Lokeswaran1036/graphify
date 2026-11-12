"use client";

import * as React from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/menu";
import { ConfirmProvider } from "@/components/ui/confirm";
import { useTheme } from "@/components/theme";

export function Providers({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <TooltipProvider delayDuration={250}>
      <ConfirmProvider>
        {children}
        <Toaster
          position="bottom-right"
          theme={theme}
          closeButton
          richColors
          toastOptions={{ classNames: { toast: "!rounded-xl !border !border-border !shadow-[var(--shadow-pop)] !font-sans !text-[13px]" } }}
        />
      </ConfirmProvider>
    </TooltipProvider>
  );
}
