# Infinex — Complete Working Guide

Infinex is a lending, collections and accounting application for **microfinance (MFI) group/individual loans** and **gold loans**, with HR/payroll and finance built in. It runs entirely in the browser (React / Next.js) and works on phones, tablets, laptops and large monitors.

> **Read this first — sign-in.** The app has a real sign-in with **per-user passwords and roles**. There is **no default password**: the first time it opens, the Admin chooses their own password. The Admin then gives every other user a username and password under **Users**. Section 3 explains the details and the limits (it is browser-only, with no server).

---

## 1. Quick start

```bash
cd D:\TGPL\microfin\infinex-web
npm install        # first time only
npm run dev -- -p 3100
```

Open **http://localhost:3100** (also reachable as http://127.0.0.1:3100). `/` redirects to `/dashboard`.

| Command | Purpose |
|---|---|
| `npm run dev -- -p 3100` | Development server with hot reload |
| `npm run build` then `npm start` | Production build (webpack) and server. To build beside a running dev server use `NEXT_DIST_DIR=.next-build npm run build`. |
| `npx tsc --noEmit` | Type check |
| `npx eslint src` | Lint |

**If pages look stale or stuck on a loading skeleton** during development, stop the dev server, delete the `.next` folder and start it again. (The Turbopack on-disk dev cache is switched off in `next.config.ts` for exactly this reason.)

---

## 2. Technology and storage

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Radix UI, zustand + immer, sonner (toasts), cmdk (search).
- **No server or database.** All data lives in the browser's `localStorage` of the site address you open:

| Key | Holds |
|---|---|
| `infinex.db.v1` | The whole database (members, loans, payments, ledger, staff, policy…) |
| `infinex.recent` | Recently opened pages (sidebar "Recent") |
| `infinex-theme` | `light` / `dark` choice |
| `infinex.sidebar.collapsed` | Sidebar pinned/collapsed |
| `infinex.session` | Who is signed in, and when it expires |

- **Consequences:** data is per browser and per address (`localhost` and `127.0.0.1` keep **separate** data), it is not shared between users or devices, and clearing site data erases it. Use **Reset demo data** (account menu) to restore the sample data set.
- **All writes are atomic:** a save either completes fully or changes nothing (a validation error rolls everything back). Money moves only through the cash/bank ledger.

---

## 3. Sign-in, credentials and who can use it

### 3.1 How sign-in works

| Question | Answer |
|---|---|
| Is there a login page? | **Yes.** **Email + password.** The username also works as the sign-in name, for users who have no email. Emails must be unique per user. |
| What are the login credentials? | **There are none to publish.** No default password exists. The Admin creates their own on first run; every other user's password is set by an Admin. |
| First run | The app shows **"Set up your Admin sign-in"** for the Admin account (demo Admin: **Balaji**, email `balaji@infinexcorp.io`). Choose a password, confirm it, and you are signed in. |
| Password rules | 8 to 72 characters, at least one letter and one number, must not contain the username, not one repeated character. |
| Adding other users | Admin: **Administration → Users → ⋯ → Set password**. A readable temporary password is generated (you can type your own). Copy the details and share them privately. |
| Temporary passwords | By default the user must **choose a new password at first sign-in**. |
| Forgot password | Ask an Admin: **Users → ⋯ → Reset password**. |
| Change own password | Account menu (top right) → **Change password**. |
| Sign out | Account menu → **Sign out**. |
| Session | Stays signed in for **12 hours** on that browser, then asks again. Signing out in one tab signs out the others. |
| Wrong passwords | **5 failures lock that account for 5 minutes.** Messages never reveal whether a username exists. |
| Disabled users | A disabled account cannot sign in. |
| Email / username | Not case-sensitive. |
| How passwords are stored | Only as **salted PBKDF2-SHA256 hashes** (150,000 rounds). The password is never stored. |
| Secure page needed | Hashing needs `localhost` or HTTPS. A plain `http://` LAN address shows a warning and sign-in cannot work there. |
| "Last login" on Users | Set when that user signs in. |
| "Mobile OTP" on Users | A per-user **setting flag** only (needs a mobile number). No SMS is sent. |
| "Resend welcome" | Opens a welcome note you can copy. The app does not send email. |

**Demo accounts.** The sample data has **Balaji (Admin)** and **Munees (Field Agent)**. Neither has a password until you set one. After **Reset demo data** (Admin only) the app returns to first-run setup.

> **Honest limit.** There is no server. Passwords, roles and data live in this browser's storage, so sign-in keeps casual users and shared screens out and gives each person their own role, but someone who can open the browser's developer tools on that computer can still alter the stored data. Real protection needs a server (see 3.6).

### 3.2 The roles and what each one does

Each role has its own starting menus and its own allowed actions. An Admin can change both per role under **Roles & Access**. A role you add behaves like a Field Agent.

| | **Admin** | **Branch Manager** | **Field Agent** | **Accountant** |
|---|---|---|---|---|
| Starting menus | Everything | Everything except Users, Roles, Accounting Policy, Settings, Companies, Designations | Dashboard, Members, loan applications, Collections, Groups, CGT/GRT, own attendance and leave, field reports, gold loan list and payments | Dashboard, Finance (all), Reports (all), payroll, bulk disbursement, e-mandate, deposits, chits, investors, gold income and reports |
| Add and edit members | Yes | Yes | Yes | No |
| Create loan applications | Yes | Yes | Yes | No |
| Approve or reject loans and voids | Yes | Yes | No | No |
| Release loan money (disburse) | Yes | Yes | No | Yes (approved loans) |
| Void, foreclose, reschedule, top up | Yes | Yes | No | No |
| Record collections and receipts | Yes | Yes | Yes | Yes |
| Vouchers, transfers, deposits, chits, investors, bank reconciliation | Yes | Yes | No | Yes |
| Generate, approve and pay salaries | Yes | No | No | Yes |
| Create gold loans | Yes | Yes | No | No |
| Change gold schemes, products and rates | Yes | Yes | No | No |
| Close the books | Yes | Yes | No | No |
| Reopen a closed period, set passwords, reset demo data | Yes | No | No | No |

**An Admin can change these.** Under *Roles & Access* select a role and tick or untick its actions, then *Save actions* (*Reset to standard* returns to the table above). Admin itself can always do every action and cannot be limited. Approving or rejecting follows the same setting: a role that is given *Approve or reject* becomes an approver.

These action rules are checked when something is saved, not only by hiding menus, so a hidden or leftover button still cannot post anything: it shows a message naming who can do it.

### 3.3 What is enforced

1. **Menus per role.** Hidden menus disappear from the sidebar, phone menu and search, and opening the address directly shows *"You don't have access to this page"*. The starting menus above apply until an Admin saves a role's menus.
2. **Actions per role** (the table above), checked inside every function that changes data.
3. **Approvers.** Only **Admin** and **Branch Manager** approve or reject under *Pending Approvals*. Nobody approves their own void request unless no other active approver exists (the screen warns).
4. **Attendance time window** (if on in policy): non-admin roles can record check-in/out only inside the allowed windows.
5. **Safeguards on users.** You cannot disable or delete the signed-in user, nor demote or disable the only active Admin.
6. **Audit trail.** Entries are recorded under the signed-in user's name and role.

7. **Branch limit.** Everyone except an Admin sees only the members, loans, groups, accounts, cash-book entries, deposits and gold loans of their own branch (the branch on their staff record). Admins see every branch. Turn it off under *Accounting Policy → Branch limit* if staff work across branches.

### 3.4 Tightening the menus further

The starting menus in 3.2 are applied automatically. To narrow them more, edit them under **Roles & Access**, for example:

| Role | Allow | Deny |
|---|---|---|
| Admin | everything (locked) | — |
| Branch Manager | Dashboard, Customers, Loans, Collections, Groups, Reports, HR attendance/leave approvals, Finance books | Administration (Companies, Users, Roles, Policy), Gold bank master |
| Field Agent | Dashboard, Members, Collections (entry, overdue, sheet), Groups, CGT/GRT, Gold collect payment | Finance, HR & Payroll, Administration, Reports except own performance |
| Accountant | Dashboard, Finance (all), Reports, Vouchers, Cash & Bank | Loan origination, Groups/CGT, HR, Administration |

### 3.5 Set-up checklist for a new installation

1. Open the app, set the Admin password.
2. **Users**: add each person (name, role, mobile/email), then **Set password** and share the details privately.
3. **Roles & Access**: restrict each role as in 3.4.
4. **Accounting Policy**: review the rules (back-dating, approvals, GPS, attendance).

### 3.6 What true server-side security would add

A server database shared by all users, server-issued sessions or tokens, server-side permission checks, and password reset by email or SMS. The existing user fields (`username`, `role`, `mobile`, `email`, `otpLogin`, `lastLogin`) are ready for that. *(The files in `D:\TGPL\microfin\src\` such as `auth_service.js` and `rate_limiter.js` are unconnected scaffolding and are not used.)*

---

## 4. Using the app: navigation

| Area | Desktop / laptop (≥1024px) | Phone / tablet (<1024px) |
|---|---|---|
| Modules | Slim **icon rail** (icons enlarge as the pointer nears) | Bottom **dock**: Home, Loans, **Menu** (raised centre), Collect, Members |
| Pages in a module | Page list beside the rail, numbered, with descriptions on hover | **Menu** opens a full-screen grid of module tiles that unfold into their pages |
| Where am I | Breadcrumb (`Finance › Day Book`); parts are clickable | Top bar shows the module name over the page title |
| Going back | Back arrow before the breadcrumb on inner pages | Back arrow beside the page title on inner pages |
| Search | Top bar or **Ctrl/⌘ + K**: pages, quick actions, members, loans, groups | Search icon in the top bar / Menu |
| Theme | Sun/moon button | Account menu → *Light/Dark theme* (also in Menu footer) |
| Account menu | Avatar: My profile, Settings, theme, Reset demo data | same |

Other conveniences: **Recent** pages list, sidebar collapse/pin, tables with search, sort, paging and Copy/CSV/Excel/Print export; on phones tables become cards. Dashboards greet you by name on opening/refreshing (then fold away) and show the live date and time.

**Business date.** Every due date, overdue count, dashboard and new entry is measured on the *business date*. By default it **follows today's date automatically** (and rolls over at midnight). An Admin can switch it to **manual** (Accounting Policy → Business date) and roll it day by day in *Administration → Settings*; in manual mode a notice appears whenever it differs from today.

---

## 5. Modules and what each function does

### 5.1 Dashboard
- **Overview** — portfolio, overdue, today's and month collections, cash/bank balances, operational snapshot (Today/Weekly/Monthly/Yearly), branch filter, one-tap actions (Disburse loan, Collect EMIs, Add member, Receipt, Day book).
- **Executive** — aging buckets, product mix, collections and repayment, customer insights, forecasts, alerts and suggested actions, branch performance, monthly goals (editable).
- **Daily Collection Summary** — demand vs regular/arrear/advance/closure collections by branch and staff; print group receipt.
- **Hub** (compass icon) — cards linking to every dashboard.
- **Gold Dashboard** — gold portfolio, overdue, collections, cash/bank, aging, LTV watch.

### 5.2 Customers
- **Members** — registry (search, "missing photo" filter, active/inactive), **Customer 360** (exposure, overdue, KYC, risk, trust score, loans, payments, documents, group, activity; foreclose loans, new loan, statement, edit, mark inactive/activate).
- **Add Member** — personal details, KYC numbers and documents, address, nominee.

### 5.3 Loans (MFI)
- **Personal Loan / Business Loan** — individual loans assessed on income, started from the *Personal-50K* or *Business-1L* product. You enter the occupation or business name, monthly income and other EMIs; the loan is refused if all monthly repayments exceed 50% of the income. A member whose saved credit score is below 650 cannot be given a new loan.
- **E-Mandate** — register a standing bank debit for a loan (only the last four account digits are kept), mark it active when the bank accepts, create the day's debits, then record each as *Paid* (an EMI receipt is created in the bank account) or *Returned* (three returns in a row suspend the mandate). There is no live bank connection: the bank's result is entered by hand from its settlement file.
- **MFI Loans (loan book)** — all loans and requests, status pills (All/Active/Overdue/Closed), search and filters (folded behind *More filters* on phones), Pay / View / Loan card.
- **New MFI Loan** — borrower, co-borrowers, product or custom terms, fees, interest collection model, split disbursement across accounts, live preview (EMI, interest, net), form checklist, *Submit for approval* (or disburse directly when policy allows).
- **Approvals** — loan-request inbox (approve / reject with reason).
- **Bulk Disbursement** — release cash for approved loans in one batch; **KYC gate** (only verified members selectable); *Review KYC* dialog; confirm summary; exports: NEFT, FedOne, SIB NEFT, SIB payee.
- **Group Batch Loan / Group Loan Batches** — create many loans for a group at once; batch approval (4-eyes), print index.
- **Top-Up / Top-Up History**, **Foreclosure**, **EMI Schedules**, **Products**, **Schemes** (limits, fees, penalty, pre-closure, special features).
- **Loan detail** — schedule, payments, documents (loan card, promissory note, agreements), reschedule/change EMI date, amend, **void disbursement**, overdue notice.

### 5.4 Collections
- **Regular Collection Entry** — collect due EMIs by member or group; Combined / Split / **Smart (cards)** layouts; group amount **Distribute** (proportional/sequential); *Mark all selected as fully paid*; savings with EMI; account selection; confirm; receipts; print grid / all receipts. Each save records a batch.
- **Overdue Collection Entry** — arrears across many loans; filters (branch, group, member, agent, days overdue); amount per row (capped at the overdue) or *Full*; confirm; receipts.
- **Collection Sheet** — printable centre-wise sheet.
- **Group Collection Board** — per-group progress for a date (completed / partial / not started), demand vs collected, bucket summary, print day receipt.
- **Field Collections** — every saved run per agent: expected, collected, efficiency, receipts (view/print).

### 5.5 Groups
- **MFI Groups / Create Group** — branch, type (JLG/SHG), head/president, members, meeting schedule; group detail (members, savings, loans, passbook, transfer, add/remove member, verify KYC, record meeting).
- **CGT Schedule → Conduct → GRT → CGT Register** — schedule training (one open session per group), capture attendance and scores (0–100, not before the scheduled date), record GRT result; a **PASS** clears the group for loans.

### 5.6 Finance
Cash Book, Day Book, **Cash & Bank Accounts** (statement, balance adjust, transfer, opening balance), Account Transactions (ledger with running balance), Receipt/Payment Voucher, Vouchers list, Ledger Transfer, Chart of Accounts, Forecast & Budget, plus three newer tools:
- **Bank Reconciliation** — pick a bank account, statement date and the closing balance on the statement, then tick the cash-book entries that appear on the statement. Save is allowed only when the cleared balance equals the statement balance. Reconciled entries are marked; *Undo last* reopens the latest statement.
- **Day & Period Close** — locks the books through a chosen date. Closing needs an Admin or Branch Manager and is blocked while void requests are pending or an account is negative. Afterwards nothing can be posted on or before that date (collections, vouchers, transfers, disbursements are refused with a message). Only an Admin can reopen, with a reason; every close and reopen is logged.
- **Chit Funds** — a chit has as many subscribers as months. Each month is auctioned: the winner accepts a discount (at most 30% of the value, and at least the foreman commission), takes the rest as the prize, and the discount less the commission is shared as a dividend that lowers that month's instalment. The winner must have paid all earlier months, can win only once, and must pay the month before the prize is released. The last month goes to the last subscriber with no discount. Cash book types: *Chit Instalment*, *Chit Prize Payout*; the commission is the difference.
- **Investors** — people or firms who lend to the company. Capital in (*Investor Capital*), simple interest per year paid monthly or at maturity (*Investor Interest Paid*), capital repaid only at maturity (*Investor Capital Repaid*). Payments are refused if the account lacks the money.
- **Deposits (FD / RD)** — fixed deposits (lump sum) and recurring deposits (monthly instalment) from members. Money goes through the cash book (*FD Deposit*, *RD Instalment*, *Deposit Repayment*, *Deposit Interest Paid*). Interest compounds quarterly; maturity value is shown when opening. Closing before maturity pays interest at 1% below the deposit rate for the time held. The Deposits page shows what is owed to members today.

### 5.7 Reports
Disbursement Register, Repayment Schedule, NPA, Pending Collection, KYC Pending, Branch Performance, Agent Performance, DCB (centre-wise and member-wise), PAR, Aging, **Loan Outstanding** (principal and interest still due per loan), **Group Performance** (portfolio, overdue, PAR and recovery per group), **CGT / GRT Compliance** (groups cleared, and groups that lent before clearing), **Loan-Deposit Ratio** (portfolio against deposits and group savings, per branch), **Priority Sector Lending** (portfolio by loan purpose, matched by keyword) and **Regulatory Returns** (PAR 1/30/60/90, provisioning, borrower counts, exportable). Gold reports are under Gold Loans.

**Field Route** (Collections menu) lists one agent's dues for a day in a nearest-next order, using the GPS saved with earlier receipts, with a route sketch and links that open Google Maps. Stops with no saved place come last.

**ID & credit** (button on a member's page) checks the Aadhaar check digit and PAN pattern and records a credit-bureau score you enter from a report you pulled. It does not contact UIDAI, NSDL or any bureau.

### 5.8 HR & Payroll
Staff, **Attendance** (monthly grid, weekly-off days, check-in/out), **Salary** (bulk generate from profiles + attendance, approve, pay), Salary Profiles (CTC), Staff Transfer, Documents (letters from templates with placeholder highlighting), Letter Templates, **Leave** (apply, balance), Leave Types (seed balances), Leave Approvals, Incentives (+ rules by Gold/MFI), Staff Handover (bulk or selective), Daily Coverage, Staff Performance (target vs achievement).

### 5.9 Gold Loans
Gold Dashboard, **Gold Loans** book, **New Gold Loan** (items, purity, weight, gold value from today's rate, LTV guard, fees, EMI option, agreement + ticket), Gold Loan Schemes (slab interest, day-count, rounding), **Gold Loan Products** (ready-made loans: a scheme plus fixed tenure and a per-gram and/or maximum ticket cap; choosing one on *New Gold Loan* locks scheme, rate, LTV, penalty and due date, and the limits are enforced when the loan is saved), **Gold Foreclosure** and Multi-Loan Repledge/Foreclosure, Repledge Batches (create / activate / cancel), Gold Payments and Receipts, Overdue Notices, **Gold Rate**, Bank Master, Gold Loan Reports (daily collection, disbursement, interest income, customer history, risk, high-risk, NPA, auction eligible, valuation, inventory, auction P&L, LTV, balance sheet, P&L), Income P&L, Income Forecast, Gold Analytics.

### 5.10 Administration
- **Companies / Branches / Designations** — organisation set-up.
- **Users** — create/edit users (name, username, mobile, email, designation, role, branch, CTC), disable/enable, mobile-OTP flag, welcome note, delete (blocked when referenced). Search by name, username, mobile, email, branch.
- **Roles & Access** — add roles; per-role menu permissions with Allow all / Deny all per section.
- **Pending Approvals** — loan applications and void requests: approve / reject, history.
- **Settings** — business date (automatic or manual), monthly goals, accounting policy shortcut, reset demo data.
- **Accounting Policy** — see section 7.

---

## 6. Role-by-role: who does what (typical day)

| Person (role) | Typical tasks in the app |
|---|---|
| **Field Agent** | Open **Collect** (Smart layout on a phone) → pick account → enter amounts per member or distribute a group amount → *Save* → hand receipts; **Overdue Collection Entry** for arrears; check **Group Collection Board**; record attendance/leave; see own **Staff Performance**. |
| **Branch Manager** | Review **Pending Approvals** (loan applications, voids); run **Bulk Disbursement** after KYC; schedule CGT/GRT and clear groups; watch **Executive** dashboard, **Field Collections** efficiency, Aging/PAR/NPA; approve leave; manage branch staff. |
| **Accountant** | Vouchers, Cash/Bank statements and transfers, Day Book/Cash Book, Forecast & Budget, reports, salary generation and payment. |
| **Admin** | Everything above, plus: Users, Roles & Access, Accounting Policy, Settings (business date, goals), Companies/Branches/Designations, reset/restore data. |

---

## 7. Accounting Policy (Administration → Accounting Policy)

| Setting | Effect |
|---|---|
| **Business date: follow today automatically** | ON (default): business date = today, rolls at midnight. OFF: manual roll in Settings. |
| **CGT/GRT before group loans** | Group loans only after the group passes GRT. |
| **Allow loan disbursement void** | Enables *Void disbursement* (only while no payment has been collected, not for top-ups). |
| **Require approval before a void** | Void becomes a request another approver must accept. |
| **Require approval before disbursement** | Every MFI loan is a pending request; the loan form's approval switch is locked on. |
| **Back-date window (days)** | How far back loan, disbursement, collection and payment dates may be set (0–365, default 30). |
| **Sunday rule** | Move EMI dates that fall on Sunday to Monday or Saturday (new loans only). |
| **Insurance premium / GST on fees** | Classify as Liability (pass-through) or Income in Forecast & Budget. |
| **Require GPS on collection** | Saving a collection captures the device location onto each receipt; blocks save if unavailable. |
| **Attendance time window** | Non-admins can only record in/out times inside set windows. |
| **Gold: recalculate interest to payment date** | ON: interest follows the payment date entered; OFF: interest runs to today. |

---

## 8. Key workflows

### 8.1 MFI loan, start to finish
1. **Loans → New MFI Loan**: choose branch, borrower, product (or *Custom loan*), field agent; check the live preview (EMI, total interest, net disbursement) and the checklist; **Submit for approval**.
2. **Pending Approvals** (or Loans → Approvals): an approver reviews and **Approves** (or Rejects with a reason).
3. **Loans → Bulk Disbursement**: if the member's KYC is *Not verified*, open **Review KYC**, attach the required house photo, set **Verified**. Tick the loan, choose payment mode and the paying account, **Confirm disbursement**. The cash/bank ledger is debited by the **net** amount and the 25-instalment (or chosen) schedule is created; the loan becomes **Active**.
4. **Collections**: record payments in Regular/Overdue entry, or per loan via **Pay**. A receipt number is issued and the ledger is credited.
5. When every instalment is cleared the loan closes automatically; early settlement via **Foreclosure**; mistakes caught before any payment via **Void disbursement**.

### 8.2 Group lending (CGT → GRT → loans)
**Create Group** → **CGT Schedule** (pick group and date) → **Conduct** (attendance + scores) → **Save attendance and continue to GRT** → record **PASS** → group is cleared and group loans are allowed.

### 8.3 Daily field collection
Collections → pick **account** → filter (centre/staff) → enter or distribute amounts → *Mark selected as fully paid* if appropriate → **Save all collection** → confirm → print receipts. The run is stored under **Field Collections**.

### 8.4 Gold loan
**Gold Rate** (set today's rate) → **New Gold Loan** (member, items, purity, weight → gold value; amount must stay within the LTV limit, a confirmation appears above 85% LTV) → create and print ticket/agreement → **Collect payment** (interest only / part payment / full redemption) → **Foreclosure** or **Repledge Batches** as needed.

### 8.5 Payroll
Salary Profiles (CTC) → Attendance → **Salary → Bulk generate** → **Approve** → pay; Leave: apply → approve; Incentives from rules.

### 8.6 Approving a void
Loan detail → **Void disbursement** (reason) → request appears in **Pending Approvals** → a *different* approver approves; the loan is voided and the net cash returns to the account it came from.

---

## 9. Calculations and rules

**Interest methods:** *Flat* (interest on the original principal for the term) and *Reducing balance* (EMI formula). **Collection models:** *Standard* (interest in each EMI), *Cut* (total interest deducted upfront, clean EMIs), *Front-loaded* (broken-period interest added to the first EMI).

**Fees:** processing fee, insurance, document charge (each a % or amount) and GST on fees are deducted at disbursement → **Net disbursement = amount − fees − GST − advance interest**. In the cash book the **full amount goes out** and each fee comes back in as its own income line (*MFI Processing Fee, MFI Insurance Fee, MFI GST on Fee, MFI Advance Interest*), so the cash effect is the net amount and fee income is visible. Voiding a loan reverses all of these. Loans disbursed before this change keep their single net posting.

**Worked example (verified against the reference demo):** ₹10,000, 51.99% flat, 25 weeks, three fees of 2% → EMI ₹500 (₹400 principal + ₹100 interest), total interest ₹2,500, net disbursed ₹9,400.

**Payments:** allocated to the earliest unpaid instalments, **interest first, then principal**; amount cannot exceed the total payable; zero/negative and future-dated payments are rejected; dates are limited by the back-date window.

**Monthly dates** clamp to month-end (31 Jan + 1 month = 28/29 Feb). Whole-rupee rounding is used.

**Gold:** loan amount must be within `gold value × LTV%`; interest per scheme (flat monthly, slab, day-count); penalty after grace.

**Other guards:** one open CGT session per group; attendance scores 0–100; KYC *Verified* needs a house photo and gates bulk disbursement; duplicate-loan and scheme-limit checks on the loan form.

---

## 10. Demo data (first launch / after Reset)

- Company **Infinex** (code 005); branches **Hosur (HO)**, **IB-KARATTUPALAYAM**, **SHRI YUVI CAPITAL FINANCE**.
- Staff: **Balaji** (Admin, Branch Manager designation, Hosur) and **Munees** (Field Agent, Field Officer).
- Accounts: Hosur-Branch-Cash Drawer (cash), CSB-Hosur (bank), SBI-Hosur-Balaji (bank, default).
- Products 10K10W, 20K25W, Monthly-30K; schemes 10K10W, 20K25W; a few sample members, a group, loans and gold loans.
- The seed's business date is 18 Jun 2026, but with the default automatic business date it moves to today on first load.

---

## 11. Devices and layout

| Width | Device class | Behaviour |
|---|---|---|
| < 360px | very small phones | one column, button text wraps |
| < 640px | phones | bottom dock + full-screen menu, two-up buttons, tables as cards, two-up KPI tiles, bottom-sheet dialogs |
| 640–1023px | tablets (portrait/landscape) | same dock/menu, multi-column forms |
| 1024px + | laptops | persistent sidebar, breadcrumb, search, base text 15px up to 1535px |
| 1536px + | large monitors | wider content (max 1600px), full 16px text |

Touch targets grow on touch devices; no page scrolls sideways at 320px and above. Light and dark themes are available.

---

## 12. Known limits and not-yet-built items

- **No server** (section 3). Sign-in is browser-side; data and passwords are local to one browser, not shared between devices.
- Priority-sector grouping is by keyword in the loan purpose; check the *Other purposes* row. Provisioning percentages on the returns screen are a common microfinance norm: confirm them for your registration before filing.
- Live Aadhaar/PAN/credit-bureau lookups and live bank debits for e-mandates are not connected: they need an agreement with the provider. The app records the numbers, checks their form, and takes the results by hand.
- Email and SMS are never sent by the app (welcome notes are copy/mailto).
- Rounding is to whole rupees (the reference shows paise on tiny amounts).

---

## 13. Troubleshooting

| Symptom | Fix |
|---|---|
| Blank page / endless loading skeleton in development | Stop the dev server, delete `.next`, restart; hard-refresh (Ctrl+Shift+R). |
| Data "disappeared" | You opened a different address (`localhost` vs `127.0.0.1`) or cleared site data. |
| Figures look overdue after opening | The automatic business date moved to today; switch to manual in Accounting Policy if you want a fixed date. |
| "You don't have access to this page" | The signed-in role is restricted in Roles & Access. |
| Cannot select a loan in Bulk Disbursement | Member KYC is not *Verified* — use Review KYC. |
| "Allow pop-ups to print" | Allow pop-ups for the site to print receipts/documents. |

---

## 14. Project layout (for developers)

```
src/app/(app)/<route>/page.tsx   thin route files (URLs match menu entries)
src/features/<module>/…          module screens and logic (loans, people, insights, finance, hr, gold, admin)
src/components/ui/…              design system (buttons, forms, tables, dialogs)
src/components/layout/…          app shell: sidebar, top bar, dock, phone menu, search
src/lib/…                        data store, engine (loan maths, ledger), selectors, utilities
src/lib/domain/…                 shared rules: approvals, access, policy, business date, batches
APP-GUIDE.md                     this document        ARCHITECTURE.md   contributor guide
```
