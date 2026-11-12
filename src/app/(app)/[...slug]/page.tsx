"use client";

import { usePathname } from "next/navigation";
import { Hammer } from "lucide-react";
import { findNav } from "@/lib/nav";
import { PageHeader } from "@/components/ui/page";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";

/** Fallback for screens that have not been built yet, so every menu entry still resolves. */
export default function NotYetBuilt() {
  const pathname = usePathname();
  const { item } = findNav(pathname);
  return (
    <>
      <PageHeader title={item?.label ?? "Page not found"} description={item?.description} />
      <Card>
        <EmptyState
          icon={Hammer}
          title={item ? "This screen is being rebuilt" : "This page does not exist"}
          description={item ? "It is part of the new interface and will be available shortly." : "Check the address or use the menu to find what you need."}
        />
      </Card>
    </>
  );
}
