import { StatusBadge } from "@/components/ui/badge";

/** Loan / request status; a Pending request reads "Pending Approval". */
export function LoanStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status === "Pending" ? "Pending Approval" : status} />;
}
