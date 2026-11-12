import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";

export function RecordNotFound({ what, href }: { what: string; href: string }) {
  return (
    <Card>
      <EmptyState
        title={`${what} not found`}
        description="It may have been deleted, or the address is wrong."
        action={
          <Button asChild variant="outline">
            <Link href={href}>Back to {what.toLowerCase()}s</Link>
          </Button>
        }
      />
    </Card>
  );
}
