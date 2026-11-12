"use client";

import * as React from "react";
import { Bold, Italic, Minus, Underline } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sanitizeHtml } from "../lib/html";

export interface RichEditorHandle {
  setHtml: (html: string) => void;
}

const COMMANDS = [
  { cmd: "bold", label: "Bold", Icon: Bold },
  { cmd: "italic", label: "Italic", Icon: Italic },
  { cmd: "underline", label: "Underline", Icon: Underline },
  { cmd: "insertHorizontalRule", label: "Horizontal rule", Icon: Minus },
];

/** Small contentEditable editor. Initial, loaded and pasted HTML always passes the allow-list sanitiser. */
export const RichEditor = React.forwardRef<RichEditorHandle, { defaultHtml: string; onChange: (html: string) => void; extraTools?: React.ReactNode }>(
  function RichEditor({ defaultHtml, onChange, extraTools }, ref) {
    const el = React.useRef<HTMLDivElement>(null);
    const initial = React.useRef(defaultHtml);

    React.useEffect(() => {
      if (el.current) el.current.innerHTML = sanitizeHtml(initial.current);
    }, []);

    React.useImperativeHandle(ref, () => ({
      setHtml: (html) => {
        if (!el.current) return;
        el.current.innerHTML = sanitizeHtml(html);
        onChange(el.current.innerHTML);
      },
    }));

    const exec = (cmd: string) => {
      el.current?.focus();
      document.execCommand(cmd);
      if (el.current) onChange(el.current.innerHTML);
    };

    const paste = (e: React.ClipboardEvent) => {
      e.preventDefault();
      const html = e.clipboardData.getData("text/html");
      const text = e.clipboardData.getData("text/plain");
      const safe = html ? sanitizeHtml(html) : text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
      document.execCommand("insertHTML", false, safe);
      if (el.current) onChange(el.current.innerHTML);
    };

    return (
      <div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-t-lg border border-b-0 border-input bg-muted/50 p-1.5" role="toolbar" aria-label="Formatting">
          {COMMANDS.map(({ cmd, label, Icon }) => (
            <Button key={cmd} type="button" size="icon-sm" variant="ghost" aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(cmd)}>
              <Icon />
            </Button>
          ))}
          {extraTools && <span className="ml-auto flex items-center gap-1.5">{extraTools}</span>}
        </div>
        <div
          ref={el}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Document content"
          onInput={(e) => onChange(e.currentTarget.innerHTML)}
          onPaste={paste}
          className="min-h-80 rounded-b-lg border border-input bg-card px-5 py-4 text-sm leading-7 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15 [&_hr]:my-3 [&_hr]:border-border [&_li]:ml-5 [&_li]:list-disc [&_mark]:rounded-sm [&_mark]:bg-warning-soft [&_mark]:px-0.5 [&_mark]:text-foreground [&_p]:mb-3"
        />
      </div>
    );
  },
);
