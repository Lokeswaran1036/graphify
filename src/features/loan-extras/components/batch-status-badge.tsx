import { Badge, type Tone } from "@/components/ui/badge";
import { batchStatusLabel, type BatchStatus } from "../lib/batch";

const TONE: Record<BatchStatus, Tone> = { PendingReview: "warning", Approved: "info", Rejected: "danger", Disbursed: "success", Empty: "neutral" };

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  return <Badge tone={TONE[status]} dot>{batchStatusLabel(status)}</Badge>;
}
