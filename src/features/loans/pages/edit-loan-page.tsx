"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FileX } from "lucide-react";
import { useData } from "@/lib/store";
import { requestsOf } from "@/lib/domain/loan-requests";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { LoanForm } from "../components/loan-form";

export function EditLoanPage() {
  const { id } = useParams<{ id: string }>();
  const db = useData();
  const request = requestsOf(db).find((r) => r.id === id);
  if (!request || request.status !== "Pending") {
    return (
      <>
        <PageHeader title="Edit loan request" backHref={request ? `/loans/${id}` : "/loans"} />
        <Card>
          <EmptyState
            icon={FileX}
            title="Only pending loan requests can be edited"
            description={request ? "This request has already been decided." : "The loan request was not found."}
            action={<Button asChild variant="outline"><Link href={request ? `/loans/${id}` : "/loans"}>{request ? "Back to the loan" : "Back to the loan book"}</Link></Button>}
          />
        </Card>
      </>
    );
  }
  return (
    <Suspense>
      <LoanForm editing={request} />
    </Suspense>
  );
}
