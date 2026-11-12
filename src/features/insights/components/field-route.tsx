"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, MapPin, Navigation } from "lucide-react";
import { useData } from "@/lib/store";
import { activeLoans, memberOf, staffName } from "@/lib/engine";
import { inr } from "@/lib/utils";

const phoneHref = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader, StatCard } from "@/components/ui/page";
import { effAgent, loanDue, myStaffId } from "../lib/calc";
import { useNavState } from "./filters";

interface Stop {
  key: string;
  memberId: string;
  name: string;
  mobile: string;
  place: string;
  due: number;
  late: number;
  loans: number;
  geo?: { lat: number; lng: number };
}

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

/** Visits with a known place first, each next stop being the nearest one left; the rest follow, most overdue first. */
export function orderStops(stops: Stop[]): Stop[] {
  const withGeo = stops.filter((s) => s.geo);
  const rest = stops.filter((s) => !s.geo).sort((a, b) => b.late - a.late);
  const route: Stop[] = [];
  let cur = withGeo.length ? withGeo.reduce((a, b) => (b.late > a.late ? b : a)) : undefined; // begin with the most overdue
  const left = new Set(withGeo);
  while (cur) {
    route.push(cur);
    left.delete(cur);
    let next: Stop | undefined;
    let best = Infinity;
    for (const s of left) {
      const d = km(cur.geo!, s.geo!);
      if (d < best) { best = d; next = s; }
    }
    cur = next;
  }
  return [...route, ...rest];
}

export function routeLength(route: Stop[]): number {
  const g = route.filter((s) => s.geo);
  return g.slice(1).reduce((t, s, i) => t + km(g[i].geo!, s.geo!), 0);
}

const mapsUrl = (stops: Stop[]) => {
  const pts = stops.slice(0, 10).map((s) => (s.geo ? `${s.geo.lat},${s.geo.lng}` : encodeURIComponent(s.place))).filter(Boolean);
  if (pts.length < 1) return "";
  const dest = pts[pts.length - 1];
  const way = pts.slice(0, -1);
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}${way.length ? `&waypoints=${way.join("%7C")}` : ""}&travelmode=driving`;
};

export function FieldRoutePage() {
  const db = useData();
  const me = myStaffId(db);
  const agents = db.staff.filter((s) => s.active);
  const [f, setF] = useNavState("ins.route", { agent: "", date: "" });
  const date = f.date || db.businessDate;
  const agent = f.agent || (agents.some((a) => a.id === me) ? me : (agents[0]?.id ?? ""));

  const stops = (() => {
    const byMember = new Map<string, Stop>();
    for (const l of activeLoans(db)) {
      const owner = effAgent(db, l.agentId, date);
      if (owner !== agent) continue;
      const d = loanDue(db, l, date);
      if (d.total <= 0) continue;
      const m = memberOf(db, l.memberId);
      if (!m) continue;
      const pay = [...db.payments].filter((p) => p.memberId === m.id && p.geo).sort((a, b) => b.date.localeCompare(a.date))[0];
      const cur = byMember.get(m.id);
      if (cur) {
        cur.due += d.total;
        cur.late = Math.max(cur.late, d.late);
        cur.loans += 1;
      } else {
        byMember.set(m.id, {
          key: m.id, memberId: m.id, name: m.name, mobile: m.mobile, place: [m.address, m.city].filter(Boolean).join(", "), due: d.total, late: d.late, loans: 1,
          geo: pay?.geo ? { lat: pay.geo.lat, lng: pay.geo.lng } : undefined,
        });
      }
    }
    return orderStops([...byMember.values()]);
  })();

  const mapped = stops.filter((s) => s.geo);
  const totalDue = stops.reduce((a, s) => a + s.due, 0);
  const url = mapsUrl(stops);

  return (
    <>
      <PageHeader title="Field route" description="Today's visits for one agent, ordered so each stop is the nearest one left. Places come from the GPS saved with earlier receipts." />
      <Card className="mb-4">
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-3">
          <Field label="Agent"><Select value={agent} onValueChange={(v) => setF({ agent: v })} options={agents.map((a) => ({ value: a.id, label: a.name }))} /></Field>
          <Field label="Date"><Input type="date" value={date} onChange={(e) => setF({ date: e.target.value })} /></Field>
          <div className="flex items-end">
            <Button asChild variant="outline" className="w-full" disabled={!url}><a href={url || undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!url}><Navigation /> Open route in Google Maps <ExternalLink className="size-3.5" /></a></Button>
          </div>
        </CardContent>
      </Card>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Visits" value={stops.length} />
        <StatCard label="To collect" value={inr(totalDue)} />
        <StatCard label="With a known place" value={`${mapped.length}/${stops.length}`} />
        <StatCard label="Route length" value={mapped.length > 1 ? `${routeLength(stops).toFixed(1)} km` : "–"} />
      </div>

      {!stops.length ? (
        <EmptyState icon={MapPin} title="Nothing to collect" description={`${staffName(db, agent) || "This agent"} has no dues on ${date}.`} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Card>
            <CardHeader title="Visit order" />
            <CardContent>
              <ol className="grid gap-2">
                {stops.map((s, i) => (
                  <li key={s.key} className="flex items-start gap-3 rounded-xl border border-border p-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium"><Link href={`/members/${s.memberId}`} className="hover:underline">{s.name}</Link> {s.late > 0 && <Badge tone={s.late >= 30 ? "danger" : "warning"} className="ml-1">{s.late} days late</Badge>}</p>
                      <p className="truncate text-xs text-muted-foreground">{s.place || "No address saved"}{!s.geo && " · place not known yet"}</p>
                      <p className="mt-1 text-sm"><b>{inr(s.due)}</b> due{s.loans > 1 && ` on ${s.loans} loans`}</p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1.5">
                      {s.mobile && <Button asChild size="sm" variant="outline"><a href={phoneHref(s.mobile)}>Call</a></Button>}
                      <Button asChild size="sm" variant="outline"><a href={s.geo ? `https://www.google.com/maps/search/?api=1&query=${s.geo.lat},${s.geo.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.place)}`} target="_blank" rel="noopener noreferrer">Map</a></Button>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
          <Card className="self-start">
            <CardHeader title="Route sketch" description="Schematic: north is up, not to scale." />
            <CardContent><RouteSketch stops={mapped} /></CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

function RouteSketch({ stops }: { stops: Stop[] }) {
  if (stops.length < 1) return <p className="text-sm text-muted-foreground">No stop has a saved place yet. Turn on GPS capture in Accounting Policy and collect with location on, and places appear here.</p>;
  const W = 320, H = 260, P = 24;
  const lats = stops.map((s) => s.geo!.lat), lngs = stops.map((s) => s.geo!.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const sx = (lng: number) => (maxLng === minLng ? W / 2 : P + ((lng - minLng) / (maxLng - minLng)) * (W - 2 * P));
  const sy = (lat: number) => (maxLat === minLat ? H / 2 : H - P - ((lat - minLat) / (maxLat - minLat)) * (H - 2 * P));
  const path = stops.map((s, i) => `${i ? "L" : "M"}${sx(s.geo!.lng).toFixed(1)},${sy(s.geo!.lat).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sketch of the visit route" className="w-full rounded-xl border border-border bg-muted/30">
      <path d={path} fill="none" stroke="var(--primary)" strokeWidth="2" strokeDasharray="5 4" />
      {stops.map((s, i) => (
        <g key={s.key}>
          <circle cx={sx(s.geo!.lng)} cy={sy(s.geo!.lat)} r="10" fill="var(--primary)" />
          <text x={sx(s.geo!.lng)} y={sy(s.geo!.lat) + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--primary-foreground)">{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}
