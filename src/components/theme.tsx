"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/menu";

export type Theme = "dark" | "light";
const KEY = "infinex-theme";

/** Runs before first paint (inlined in <head>) so there is no flash. Dark unless the user toggled to light. */
export const themeInitScript = `try{if(localStorage.getItem("${KEY}")==="light"){document.documentElement.setAttribute("data-theme","light");var m=document.querySelector('meta[name=theme-color]');m&&m.setAttribute("content","#f4f6fa")}}catch(e){}`;

const listeners = new Set<() => void>();
const read = (): Theme => (typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");

export function setTheme(t: Theme) {
  if (t === "light") document.documentElement.setAttribute("data-theme", "light");
  else document.documentElement.removeAttribute("data-theme");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#f4f6fa" : "#070b12"); // phone browser chrome follows the theme
  try {
    localStorage.setItem(KEY, t);
  } catch {}
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => "dark",
  );
}

export function ThemeToggle() {
  const theme = useTheme();
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <Tooltip content={`Switch to ${next} theme`}>
      <Button variant="outline" size="icon" onClick={() => setTheme(next)} aria-label={`Switch to ${next} theme`}>
        {theme === "dark" ? <Sun /> : <Moon />}
      </Button>
    </Tooltip>
  );
}
