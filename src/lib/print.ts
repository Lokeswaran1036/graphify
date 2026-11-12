import { toast } from "sonner";
import type { DB } from "./types";

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Opens a print-ready document (company header + your HTML body) in a new window and starts printing.
 * `bodyHtml` must already be escaped / trusted HTML. Use the `.r` class for right-aligned cells.
 */
export function printDocument(db: DB, title: string, bodyHtml: string, extraCss = "") {
  const w = window.open("", "_blank");
  if (!w) {
    toast.warning("Allow pop-ups to print");
    return;
  }
  w.document.write(
    `<!doctype html><title>${esc(title)}</title><style>body{font:12px Arial,sans-serif;margin:18px;color:#111}table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #888;padding:4px 6px;text-align:left}th{background:#eee}h1,h2,h3{margin:4px 0}.r{text-align:right}${extraCss}</style>` +
      `<h2>${esc(db.company.name)}</h2><div>${esc([db.company.address, db.company.city].filter(Boolean).join(", "))} ${esc(db.company.phone)}</div><h3>${esc(title)}</h3>${bodyHtml}<script>setTimeout(()=>print(),300)<\/script>`,
  );
  w.document.close();
}

export { esc as escapeHtml };
