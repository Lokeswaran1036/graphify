# Infinex web — architecture & contributor guide

Infinex is a lending, collections and accounting application for microfinance (MFI) and gold-loan operations.
This project (`infinex-web`) is the **React / Next.js rebuild** of an earlier vanilla-JavaScript app, which stays on disk as the
**behavioural reference**: `D:\TGPL\microfin\microfin\` (served at <http://127.0.0.1:8780/index.html>; the data is `localStorage`
key `microfin.v1`; reset it with `localStorage.clear()`; routes are `#/<path>`, e.g. `#/loans/new`).
Goal: **same behaviour, same numbers, same validations — in a modern, professional SaaS interface.**

## Stack
Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 · Radix UI primitives · lucide-react icons ·
zustand + immer (data store) · sonner (toasts) · cmdk (search) · recharts (charts, only if a chart is really needed).
The data lives in the browser (`localStorage`), so every page is a **client component** (`"use client"`).
> This is a newer Next.js than most documentation: if unsure about an API, read `node_modules/next/dist/docs/` first.
> Dynamic route params in client pages: `const { id } = useParams<{ id: string }>()` from `next/navigation`.

Run: the dev server is already running at **http://127.0.0.1:3100** (do not start another one; Next allows one per folder; it hot-reloads).
Type-check: `npx tsc --noEmit` (must stay clean for YOUR files; other people's files may be mid-edit). Lint: `npx eslint <your files>`.

## Folder layout
```
src/app/(app)/<route>/page.tsx   thin route files. URL paths MATCH the legacy routes (loans/new, groups/[id]/edit …)
src/features/<module>/…          everything specific to a module: components, hooks, helpers, types
src/components/ui/…              design system (shared, do not edit — see below)
src/components/layout/…          app shell: sidebar, top bar, search, user menu (do not edit)
src/lib/…                        shared data layer (see below)
src/lib/domain/<name>.ts         NEW shared domain helpers needed by 2+ modules (create early, check the folder before writing your own)
```
Only edit files that belong to your module. If you find a bug or a missing capability in a shared file
(`components/ui`, `components/layout`, `lib/*.ts` that already exist), do NOT edit it: work around it locally and report it in your final message.
You MAY add new files anywhere under your module and under `src/lib/domain/`.
Every menu entry already exists (`src/lib/nav.ts`); a catch-all page shows "being rebuilt" until you add the real route file —
a real `page.tsx` automatically takes precedence.

## Data layer (`src/lib`)
* `useData()` (from `@/lib/store`) → the whole database `DB` (reactive). Types in `@/lib/types`.
* **All writes** go through `useDB.getState().update((draft) => { … })`: the callback gets a mutable draft; if it **throws**, nothing is saved
  (atomic). Use engine functions inside it so ledger rules stay in one place. Persistence is automatic.
* `run(() => …, "Success message")` (from `@/lib/actions`) wraps a write: shows the thrown `Error.message` as an error toast and returns `undefined`.
* Engine (`@/lib/engine`, a faithful port of the legacy `core.js`): `calcLoan`, `loanStats`, `allocate`, `recordPayment`, `payCls`, `acctBal`, `addTxn`,
  `nextSeq`, `instOwed/instDone`, `FREQ`, `addPeriod`, and lookups `memberOf/memberName/branchName/staffName/groupName/accountOf/loanOf/activeLoans`.
  Mutating helpers must be called with a draft (inside `update`). Money moves ONLY via `addTxn` against `db.accounts`.
* Selectors (`@/lib/selectors`): `cashTotals`, `fyStart`, `periodRange`, `sumPay`, `portfolio`, `inBranch`.
* Utilities (`@/lib/utils`): `cn`, `num`, `money`, `inr`, `inr2`, `inrShort`, `pct`, date helpers (`dshow`, `dshort`, `addDays`, `daysBetween`, `pd`, `fd`, `weekday`, `monthLabel`),
  `uid`, `initials`, `download`, `csvCell`. `@/lib/print` → `printDocument(db, title, bodyHtml)` for printable documents.
* Module data created on demand (`db.savings`, `db.cgtSess`, `db.loanReqs`, `db.gold` …) is typed loosely in `DB`; define precise types in your feature folder and create the collection lazily
  inside `update` (`d.savings ??= []`). Keep the **same field names as the legacy app** so behaviour (and old saved data) stays compatible.
* Dates are ISO `YYYY-MM-DD` strings. "Today" is `db.businessDate` (never `new Date()`) — the business date is user-controlled.
* Never mutate `db` outside `update`. Never read `localStorage` directly.

## UI kit (`@/components/ui/*`) — use these, don't hand-roll
| Need | Import |
|---|---|
| Buttons (`variant` default/secondary/outline/ghost/destructive/success/link, `size` sm/md/lg/icon/icon-sm, `loading`, `asChild`) | `button` |
| `Input`, `Textarea`, `Select` (native, `options`/`placeholder`/`onValueChange`), `Field` (label+hint+error+required), `CheckboxField`, `Checkbox`, `Switch`, `Label` | `form` |
| `Card`, `CardHeader`(title, description, actions), `CardContent`, `CardFooter`, `SectionLabel`, `KV` | `card` |
| `PageHeader`(title, description, actions, backHref, meta), `Grid`(cols 1-6), `StatCard`, `StackBar`, `Progress` | `page` |
| `DataTable` — columns `{id, header, cell?, accessor?, exportValue?, align?, sortable?, noExport?}`, search, sort, paging, CSV/Excel/print export, `footer`, `toolbar`, `onRowClick`, `rowClassName` | `data-table` |
| `Dialog…`, `Sheet…` (right drawer for create/edit forms) | `dialog` |
| `DropdownMenu…`, `Popover…`, `Tooltip`, `Tabs…`, `Segmented` | `menu` |
| `Badge`, `StatusBadge` (maps Active/Pending/Overdue… to colours) | `badge` |
| `EmptyState`, `Alert`, `Skeleton`, `Spinner` | `feedback` |
| `useConfirm()` → `await confirm({title, description, confirmLabel, tone:"danger"})` replaces `window.confirm` | `confirm` |
| toasts: `import { toast } from "sonner"` → `toast.success/error/warning(...)` | — |

Colours come from semantic tokens only (`bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`, `text-success`, `bg-danger-soft` …) — never hard-coded hex values in components.

## Page conventions (the "feel" of the product)
1. Start every page with `<PageHeader title description actions />`; page content in `Card`s on the grey background; KPI rows with `StatCard` in a `Grid`.
2. Lists → `DataTable` inside a `Card` (give accessors so search/sort/export work). Row actions as small buttons or a `DropdownMenu`. Status columns use `StatusBadge`.
3. Create/edit forms: a full page for long forms (sections in `Card`s, sticky action bar at the bottom) or a `Sheet`/`Dialog` for short ones. Labels above fields, inline errors via `Field error`, required marked.
4. Validate **before** writing; show messages next to the field when possible, otherwise `toast.error`. The legacy validation rules and messages must be preserved or improved — never weakened.
5. Destructive or irreversible actions (void, delete, foreclose, reverse, reset) → `useConfirm({ tone: "danger" })`.
6. Always handle: empty data (EmptyState with a helpful action), not-found ids (friendly message + link back), and loading (the shell already waits for data).
7. Numbers: `tabular` class on figures, amounts via `inr()/inr2()`, right-aligned in tables.
8. Accessibility: real buttons/links, labels on every control, focus states are built into the kit, no colour-only status, keyboard reachable.
9. No emoji in the UI. Icons from `lucide-react`. No `dangerouslySetInnerHTML` (printable documents go through `printDocument`).
10. Code quality: strict TypeScript, no unused code, small components, shared logic in `src/features/<module>/lib` or `src/lib/domain`.

## Testing
Drive the real UI with Python Playwright and the system Edge (`chromium.launch(channel="msedge", headless=True)`), run with `python -X utf8`.
Each Playwright launch is a fresh profile = fresh demo data (key `infinex.db.v1`). To compare behaviour, perform the same operations in the legacy app
(http://127.0.0.1:8780/index.html, key `microfin.v1`) and compare the resulting numbers. Seed data is identical in both apps.
Keep your test scripts in your scratchpad, not in the repo. Check every page you build for: console errors, empty state, invalid input, and a narrow (390px) viewport.

## Design language: "Midnight Volt" (dark theme)
Near-black ink surfaces with a faint lime/blue glow and dot-grid backdrop, ONE accent (volt-lime `--primary`), hairline borders (`--border` = 8% white),
rounded-2xl panels, big tight headlines and mono micro-labels. Everything reads semantic tokens from `src/app/globals.css`; never hard-code colours.
* `PageHeader` shows a lime mono section label (defaults to the menu section), a large headline, and an optional muted second line: `titleMuted="at a glance."`.
* `CardHeader` takes `eyebrow` (lime mono label above the title) and `index` (muted section number such as "01") for the signature panel look.
* `StatCard` / `DataTable` headers use the `.eyebrow` class (mono, uppercase, letter-spaced). Use `.eyebrow` for any small label.
* Primary buttons are lime with dark text; status colours (`success/warning/danger/info`) already have dark-theme soft backgrounds.
* Printed documents (`printDocument`) stay light on purpose.
