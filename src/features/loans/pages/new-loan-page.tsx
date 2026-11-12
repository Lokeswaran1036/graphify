"use client";

import { Suspense } from "react";
import { LoanForm } from "../components/loan-form";

export function NewLoanPage() {
  return (
    <Suspense>
      <LoanForm />
    </Suspense>
  );
}
