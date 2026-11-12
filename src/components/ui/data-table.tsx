"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Search } from "lucide-react";
import { toast } from "sonner";
import { cn, csvCell, download } from "@/lib/utils";
import { Button } from "./button";
import { Input, Select } from "./form";
import { EmptyState } from "./feedback";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./menu";

export interface Column<T> {
  id: string;
  header: React.ReactNode;
  /** Renders the cell. Falls back to the accessor value. */
  cell?: (row: T, index: number) => React.ReactNode;
  /** Plain value used for searching, sorting and exporting. */
  accessor?: (row: T) => string | number | null | undefined;
  /** Overrides accessor for export only (e.g. formatted text). */
  exportValue?: (row: T) => string | number;
  align?: "left" | "right" | "center";
  className?: string;
  sortable?: boolean;
  /** Excluded from export (e.g. an actions column). */
  noExport?: boolean;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  /** Used for export file names and the print title. */
  name?: string;
  getRowId?: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  /** Totals row: map column id -> content, computed over ALL filtered rows. */
  footer?: (rows: T[]) => Record<string, React.ReactNode>;
  searchable?: boolean;
  searchPlaceholder?: string;
  pageSize?: number;
  /** Extra controls placed in the toolbar (filters, buttons). */
  toolbar?: React.ReactNode;
  exportable?: boolean;
  empty?: React.ReactNode;
  className?: string;
  /** Hide the toolbar / pagination chrome for small embedded tables. */
  compact?: boolean;
}

const textOf = <T,>(c: Column<T>, r: T): string => {
  const v = c.exportValue ? c.exportValue(r) : c.accessor ? c.accessor(r) : undefined;
  return v == null ? "" : String(v);
};

export function DataTable<T>({
  columns,
  rows,
  name = "export",
  getRowId,
  onRowClick,
  rowClassName,
  footer,
  searchable = true,
  searchPlaceholder = "Search…",
  pageSize: initialSize = 25,
  toolbar,
  exportable = true,
  empty,
  className,
  compact,
}: DataTableProps<T>) {
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [size, setSize] = React.useState(initialSize);
  const [sort, setSort] = React.useState<{ id: string; dir: 1 | -1 } | null>(null);

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = needle ? rows.filter((r) => columns.some((c) => textOf(c, r).toLowerCase().includes(needle))) : rows;
    if (sort) {
      const col = columns.find((c) => c.id === sort.id);
      if (col?.accessor) {
        const acc = col.accessor;
        out = [...out].sort((a, b) => {
          const x = acc(a), y = acc(b);
          if (x == null) return 1;
          if (y == null) return -1;
          return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sort.dir;
        });
      }
    }
    return out;
  }, [rows, columns, q, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const cur = Math.min(page, pages);
  const slice = filtered.slice((cur - 1) * size, cur * size);
  const totals = footer ? footer(filtered) : null;

  const matrix = () => [columns.filter((c) => !c.noExport).map((c) => String(c.header)), ...filtered.map((r) => columns.filter((c) => !c.noExport).map((c) => textOf(c, r)))];
  const doExport = async (kind: "copy" | "csv" | "xls" | "print") => {
    const m = matrix();
    if (kind === "csv") download(`${name}.csv`, m.map((r) => r.map(csvCell).join(",")).join("\n"));
    else if (kind === "xls")
      download(`${name}.xls`, `<table>${m.map((r) => `<tr>${r.map((c) => `<td>${c.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</td>`).join("")}</tr>`).join("")}</table>`, "application/vnd.ms-excel");
    else if (kind === "copy") {
      try {
        await navigator.clipboard.writeText(m.map((r) => r.join("\t")).join("\n"));
        toast.success(`Copied ${m.length - 1} rows`);
      } catch {
        toast.warning("Copy was blocked by the browser");
      }
    } else {
      const w = window.open("", "_blank");
      if (!w) return toast.warning("Allow pop-ups to print");
      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      w.document.write(`<!doctype html><title>${esc(name)}</title><style>body{font:12px Arial;margin:18px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #888;padding:4px 6px;text-align:left}th{background:#eee}</style><h3>${esc(name)}</h3><table>${m.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join("")}</tr>`).join("")}</table><script>setTimeout(()=>print(),250)<\/script>`);
      w.document.close();
    }
  };

  const toggleSort = (id: string) =>
    setSort((s) => (!s || s.id !== id ? { id, dir: 1 } : s.dir === 1 ? { id, dir: -1 } : null));

  const align = (a?: string) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");
  const showBar = !compact && (searchable || exportable || toolbar);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {showBar && (
        <div className="flex flex-wrap items-center gap-2">
          {searchable && (
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                className="pl-9"
                aria-label="Search table"
              />
            </div>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {toolbar}
            {exportable && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Download /> Export
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => doExport("copy")}>Copy to clipboard</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => doExport("csv")}>Download CSV</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => doExport("xls")}>Download Excel</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => doExport("print")}>Print / save as PDF</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      )}

      {columns.some((c) => (c.sortable ?? !!c.accessor)) && filtered.length > 1 && (
        <div className="flex items-center gap-2 sm:hidden">
          <label htmlFor={`sort-${name}`} className="text-xs text-muted-foreground">Sort by</label>
          <Select
            id={`sort-${name}`}
            value={sort?.id ?? ""}
            onValueChange={(v) => setSort(v ? { id: v, dir: sort?.dir ?? 1 } : null)}
            placeholder="Default order"
            className="h-9 min-w-0 flex-1"
            options={columns.filter((c) => (c.sortable ?? !!c.accessor) && typeof c.header === "string").map((c) => ({ value: c.id, label: String(c.header) }))}
          />
          <Button variant="outline" size="icon" disabled={!sort} aria-label={sort?.dir === -1 ? "Sorted descending, switch to ascending" : "Sorted ascending, switch to descending"} onClick={() => setSort((x) => (x ? { id: x.id, dir: x.dir === 1 ? -1 : 1 } : x))}>
            {sort?.dir === -1 ? <ArrowDown /> : <ArrowUp />}
          </Button>
        </div>
      )}
      <div className="stack-wrap overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="stack-table tabular w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              {columns.map((c) => {
                const sortable = c.sortable ?? !!c.accessor;
                const active = sort?.id === c.id;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={active ? (sort!.dir === 1 ? "ascending" : "descending") : undefined}
                    className={cn("whitespace-nowrap eyebrow border-b border-border bg-foreground/[0.03] px-4 py-3 !text-[10.5px] text-muted-foreground first:rounded-tl-2xl last:rounded-tr-2xl", align(c.align))}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.id)}
                        className={cn("inline-flex items-center gap-1 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/20", c.align === "right" && "flex-row-reverse")}
                      >
                        {c.header}
                        {active ? sort!.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : <ChevronsUpDown className="size-3 opacity-40" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  {empty ?? <EmptyState title={q ? "No results" : "Nothing to show yet"} description={q ? `No records match “${q}”.` : "Records will appear here once they are added."} />}
                </td>
              </tr>
            ) : (
              slice.map((r, i) => (
                <tr
                  key={getRowId ? getRowId(r, i) : i}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={cn("group transition-colors hover:bg-primary-soft/50", onRowClick && "cursor-pointer", rowClassName?.(r))}
                >
                  {columns.map((c) => (
                    <td key={c.id} data-label={typeof c.header === "string" ? c.header : ""} className={cn("border-b border-border/70 px-4 py-2.5 align-middle group-last:border-b-0", align(c.align), c.className)}>
                      {c.cell ? c.cell(r, (cur - 1) * size + i) : (c.accessor?.(r) ?? "—")}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {totals && slice.length > 0 && (
            <tfoot>
              <tr>
                {columns.map((c) => (
                  <td key={c.id} data-label={typeof c.header === "string" ? c.header : ""} className={cn("border-t border-border bg-foreground/[0.03] px-4 py-3 text-sm font-semibold", align(c.align))}>
                    {totals[c.id] ?? ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {!compact && filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>Rows</span>
            <Select
              value={size}
              onValueChange={(v) => {
                setSize(+v);
                setPage(1);
              }}
              className="h-8 w-[4.5rem] py-0 text-[13px]"
              aria-label="Rows per page"
              options={[10, 25, 50, 100].map((n) => ({ value: n, label: String(n) }))}
            />
            <span className="tabular">
              {(cur - 1) * size + 1}–{Math.min(filtered.length, cur * size)} of {filtered.length}
            </span>
          </div>
          {pages > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon-sm" onClick={() => setPage(cur - 1)} disabled={cur <= 1} aria-label="Previous page">
                <ChevronLeft />
              </Button>
              <span className="tabular px-2">
                Page {cur} of {pages}
              </span>
              <Button variant="outline" size="icon-sm" onClick={() => setPage(cur + 1)} disabled={cur >= pages} aria-label="Next page">
                <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
