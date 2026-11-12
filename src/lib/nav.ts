import {
  BarChart3, Gem, HandCoins, IdCardLanyard, Landmark, LayoutDashboard, Settings, UserRound, UsersRound, Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  /** One line shown in search results. */
  description: string;
}
export interface NavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

/** Single source of truth for the sidebar, breadcrumbs and the command palette. */
export const NAV: NavGroup[] = [
  {
    id: "dashboard", label: "Dashboard", icon: LayoutDashboard,
    items: [
      { label: "Overview", href: "/dashboard", description: "Portfolio, collections and cash position" },
      { label: "Executive", href: "/executive", description: "Aging, forecasts, alerts and goals" },
      { label: "Daily Collection Summary", href: "/daily", description: "Collections received by day" },
    ],
  },
  {
    id: "crm", label: "Customers", icon: UserRound,
    items: [
      { label: "Members", href: "/members", description: "Member registry and Customer 360" },
      { label: "Add Member", href: "/members/new", description: "Register a new member" },
    ],
  },
  {
    id: "loans", label: "Loans", icon: Landmark,
    items: [
      { label: "MFI Loans", href: "/loans", description: "Loan book, status and overdue" },
      { label: "New MFI Loan", href: "/loans/new", description: "Create or disburse an MFI loan" },
      { label: "Personal Loan", href: "/loans/new?cat=Personal", description: "Individual loan assessed on income" },
      { label: "Business Loan", href: "/loans/new?cat=Business", description: "Loan for a business, assessed on its income" },
      { label: "Approvals", href: "/loans/approvals", description: "Loan requests awaiting a decision" },
      { label: "Bulk Disbursement", href: "/loans/bulk-disburse", description: "Disburse approved loans together" },
      { label: "E-Mandate", href: "/mandates", description: "Standing bank debits for EMIs" },
      { label: "Group Batch Loan", href: "/loans/group-batch", description: "One loan request per group member" },
      { label: "Group Loan Batches", href: "/loans/group-batches", description: "Batches created for groups" },
      { label: "Top-Up", href: "/loans/topup", description: "Close a loan and issue a larger one" },
      { label: "Top-Up History", href: "/loans/topup-history", description: "Past top-ups" },
      { label: "Foreclosure", href: "/foreclosure", description: "Close loans early" },
      { label: "EMI Schedules", href: "/emis", description: "EMI schedule of any loan" },
      { label: "Products", href: "/products", description: "Loan product setup" },
      { label: "Schemes", href: "/schemes", description: "Loan schemes and limits" },
    ],
  },
  {
    id: "collections", label: "Collections", icon: HandCoins,
    items: [
      { label: "Regular Collection Entry", href: "/collection", description: "Collect EMIs by centre" },
      { label: "Collection Sheet", href: "/collection-sheet", description: "Printable centre-wise sheet" },
      { label: "Overdue Collection Entry", href: "/collection/overdue", description: "Collect arrears from many loans in one screen" },
      { label: "Group Collection Board", href: "/collection/board", description: "Today's group-wise collection progress" },
      { label: "Field Collections", href: "/collection/batches", description: "Saved collection runs per agent, with receipts" },
      { label: "Field Route", href: "/field-route", description: "Visit order and map for an agent" },
    ],
  },
  {
    id: "groups", label: "Groups", icon: UsersRound,
    items: [
      { label: "MFI Groups", href: "/groups", description: "JLG / SHG groups" },
      { label: "Create Group", href: "/groups/new", description: "Register a new group" },
      { label: "CGT Schedule", href: "/cgt/schedule", description: "Schedule training sessions" },
      { label: "CGT Register", href: "/cgt/register", description: "CGT / GRT results" },
    ],
  },
  {
    id: "finance", label: "Finance", icon: Wallet,
    items: [
      { label: "Cash Book", href: "/cashbook", description: "Daily receipts and payments" },
      { label: "Day Book", href: "/daybook", description: "Every transaction of the day" },
      { label: "Cash & Bank Accounts", href: "/accounts", description: "Cash drawers and bank accounts" },
      { label: "Account Transactions", href: "/ledger", description: "Account statements" },
      { label: "Receipt Voucher", href: "/voucher/receipt", description: "Record money received" },
      { label: "Payment Voucher", href: "/voucher/payment", description: "Record money paid" },
      { label: "Vouchers", href: "/vouchers", description: "Posted vouchers" },
      { label: "Ledger Transfer", href: "/transfer", description: "Move money between accounts" },
      { label: "Chart of Accounts", href: "/coa", description: "Account heads" },
      { label: "Forecast & Budget", href: "/forecast", description: "Budget vs actual and cash forecast" },
      { label: "Bank Reconciliation", href: "/bank-recon", description: "Match the cash book with the bank statement" },
      { label: "Day & Period Close", href: "/period-close", description: "Lock closed days and periods" },
      { label: "Deposits (FD / RD)", href: "/deposits", description: "Fixed and recurring member deposits" },
      { label: "Chit Funds", href: "/chits", description: "Monthly auction chits" },
      { label: "Investors", href: "/investors", description: "Capital borrowed from investors" },
    ],
  },
  {
    id: "reports", label: "Reports", icon: BarChart3,
    items: [
      { label: "Disbursement Register", href: "/report/disb", description: "Loans disbursed in a period" },
      { label: "Repayment Schedule", href: "/report/sched", description: "Upcoming dues" },
      { label: "NPA", href: "/report/npa", description: "Loans past due" },
      { label: "Pending Collection", href: "/report/pending", description: "Overdue register" },
      { label: "KYC Pending", href: "/report/kyc", description: "Members with KYC pending" },
      { label: "Branch Performance", href: "/report/branch", description: "Portfolio by branch" },
      { label: "Agent Performance", href: "/report/agent", description: "Performance by agent" },
      { label: "DCB Report (Center-wise)", href: "/report/dcb", description: "Demand, collection, balance by centre" },
      { label: "DCB Report (Member-wise)", href: "/report/dcb-member", description: "Demand, collection, balance by member" },
      { label: "PAR Report", href: "/report/par", description: "Portfolio at risk" },
      { label: "Aging", href: "/report/aging", description: "Overdue buckets" },
      { label: "Loan Outstanding", href: "/report/outstanding", description: "Principal and interest still due, per loan" },
      { label: "Group Performance", href: "/report/group-perf", description: "Portfolio and recovery by group" },
      { label: "CGT / GRT Compliance", href: "/report/cgt-grt", description: "Groups cleared for lending" },
      { label: "Loan-Deposit Ratio", href: "/report/ldr", description: "Loans against deposits and savings" },
      { label: "Priority Sector Lending", href: "/report/psl", description: "Portfolio by loan purpose" },
      { label: "Regulatory Returns", href: "/report/returns", description: "PAR, NPA and provisioning summary" },
    ],
  },
  {
    id: "hr", label: "HR & Payroll", icon: IdCardLanyard,
    items: [
      { label: "Staff", href: "/staff", description: "Staff directory" },
      { label: "Attendance", href: "/attendance", description: "Monthly attendance grid" },
      { label: "Salary", href: "/salary", description: "Monthly payroll" },
      { label: "Salary Profiles", href: "/salary-profiles", description: "CTC and deductions" },
      { label: "Staff Transfer", href: "/staff-transfer", description: "Move staff between branches" },
      { label: "Documents", href: "/documents", description: "Offer and appointment letters" },
      { label: "Letter Templates", href: "/letter-templates", description: "Edit letter wording" },
      { label: "Leave", href: "/leave", description: "Apply for and track leave" },
      { label: "Leave Types", href: "/leave-types", description: "Leave policy" },
      { label: "Leave Approvals", href: "/leave-approvals", description: "Requests awaiting decisions" },
      { label: "Incentives", href: "/incentives", description: "Monthly staff payout" },
      { label: "Incentive Rules", href: "/incentive", description: "Incentive rates and slabs" },
      { label: "Staff Handover", href: "/handover", description: "Reassign a leaving staff member's work" },
      { label: "Daily Coverage", href: "/coverage", description: "Stand-in for absent staff" },
      { label: "Staff Performance", href: "/staffperf", description: "Targets vs achievement" },
    ],
  },
  {
    id: "gold", label: "Gold Loans", icon: Gem,
    items: [
      { label: "Gold Dashboard", href: "/gold/dashboard", description: "Gold portfolio and vault" },
      { label: "Gold Loans", href: "/gold/loans", description: "Gold loan book" },
      { label: "New Gold Loan", href: "/gold/loans/new", description: "Value ornaments and disburse" },
      { label: "Gold Loan Schemes", href: "/gold/schemes", description: "Interest slabs and LTV" },
      { label: "Gold Loan Products", href: "/gold/products", description: "Ready-made loans with fixed terms" },
      { label: "Gold Foreclosure", href: "/gold/foreclosure", description: "Close gold loans and release gold" },
      { label: "Repledge Batches", href: "/gold/batches", description: "Gold repledged to banks" },
      { label: "Multi-Loan Repledge", href: "/gold/multi-repledge", description: "Repledge several loans at once" },
      { label: "Gold Payments", href: "/gold/payments", description: "Payment register" },
      { label: "Gold Receipts", href: "/gold/receipts", description: "Receipt register" },
      { label: "Overdue Notices", href: "/gold/notices", description: "Notices for overdue gold loans" },
      { label: "Gold Rate", href: "/gold/rate", description: "Daily gold rates and LTV settings" },
      { label: "Bank Master", href: "/gold/banks", description: "Banks for repledge" },
      { label: "Gold Loan Reports", href: "/gold/reports", description: "Gold loan reports" },
      { label: "Income P&L", href: "/gold/income", description: "Gold loan income and expense" },
      { label: "Income Forecast", href: "/gold/forecast", description: "Expected gold loan income" },
      { label: "Gold Analytics", href: "/gold/analytics", description: "Gold portfolio analytics" },
    ],
  },
  {
    id: "admin", label: "Administration", icon: Settings,
    items: [
      { label: "Companies", href: "/companies", description: "Company profile" },
      { label: "Branches", href: "/branches", description: "Branch master" },
      { label: "Users", href: "/users", description: "Users and roles" },
      { label: "Designations", href: "/designations", description: "Job titles" },
      { label: "Settings", href: "/settings", description: "Business date, goals and data" },
      { label: "Roles & Access", href: "/roles", description: "Which menus each role can open" },
      { label: "Pending Approvals", href: "/approvals", description: "Requests waiting for a second person" },
      { label: "Accounting Policy", href: "/policy", description: "CGT, void, back-dating, approvals, GPS, attendance and fees" },
    ],
  },
];

export const HUB: NavItem = { label: "Dashboard Hub", href: "/hub", description: "All dashboards in one place" };

/** Finds the nav group + item for a pathname, matching on the longest href prefix. */
export function findNav(pathname: string): { group?: NavGroup; item?: NavItem } {
  let best: { group: NavGroup; item: NavItem } | undefined;
  for (const group of NAV)
    for (const item of group.items)
      if ((pathname === item.href || pathname.startsWith(item.href + "/")) && (!best || item.href.length > best.item.href.length)) best = { group, item };
  return best ?? {};
}
