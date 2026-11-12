"use client";

import * as React from "react";
import Link from "next/link";
import type { DB } from "@/lib/types";
import { memberOf } from "@/lib/engine";
import { Badge, type Tone } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/feedback";
import { inr } from "@/lib/utils";
import { itemsWeight } from "../lib/engine";
import { useGoldDB } from "../lib/use-gold";
import type { GoldLoan, GoldStatus } from "../lib/types";

/** Renders `C` once the gold collection exists (it is created on first visit), otherwise a skeleton. */
export function withGold<P extends { db: DB }>(C: React.ComponentType<P>) {
  return function GoldGate(props: Omit<P, "db">) {
    const db = useGoldDB();
    return db ? <C {...(props as P)} db={db} /> : <Skeleton className="h-64 w-full" />;
  };
}

const linkCls = "font-medium text-primary hover:underline";
export const LoanLink = ({ loan }: { loan?: Pick<GoldLoan, "id" | "no"> }) =>
  loan ? <Link className={linkCls} href={`/gold/loans/${loan.id}`}>{loan.no}</Link> : <>—</>;
export const MemberLink = ({ db, id }: { db: DB; id?: string }) =>
  id ? <Link className={linkCls} href={`/gold/member/${id}`}>{memberOf(db, id)?.name ?? "—"}</Link> : <>—</>;

const STATUS_TONE: Record<GoldStatus, Tone> = { Active: "success", Closed: "neutral", Auctioned: "danger", Initiated: "warning", Cancelled: "neutral" };
export const GoldStatusBadge = ({ status }: { status: GoldStatus }) => (
  <Badge tone={STATUS_TONE[status] ?? "info"} dot>{status}</Badge>
);

export const fx = (n: unknown, d = 3) => Number(n || 0).toFixed(d);
export const p1 = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)}%`;
/** 1.5L style amounts used on gold tiles. */
export const lakh = (v: number) => (Math.abs(v) >= 1e5 ? `₹${(v / 1e5).toFixed(1).replace(/\.0$/, "")}L` : inr(v));
export const itemsTxt = (l: GoldLoan) => l.items.map((i) => `${i.type} ${fx(i.net)}g`).join(", ");
export const loanGold = (l: GoldLoan) => itemsWeight(l.items);
export const memberMobile = (db: DB, id: string) => memberOf(db, id)?.mobile ?? "";
export const sumK = <T,>(arr: T[], k: keyof T | ((x: T) => number)): number =>
  arr.reduce((a, x) => a + (typeof k === "function" ? k(x) : Number(x[k]) || 0), 0);

export const MONEY = "tabular text-right";
