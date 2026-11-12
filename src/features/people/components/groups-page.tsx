"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Eye, MoreHorizontal, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { staffName } from "@/lib/engine";
import { useData, useDB } from "@/lib/store";
import { dshow, inr } from "@/lib/utils";
import type { Group } from "@/lib/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { groupSavingsTotal } from "@/lib/domain/savings";
import { deleteGroup, groupDeleteBlocker } from "../lib/groups";
import { MeetingScheduleDialog } from "./meeting-schedule-dialog";

export function GroupsPage() {
  const db = useData();
  const router = useRouter();
  const confirm = useConfirm();
  const [branch, setBranch] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [type, setType] = React.useState("");
  const [scheduling, setScheduling] = React.useState<Group | null>(null);

  const rows = db.groups.filter((g) => (!branch || g.branchId === branch) && (!status || g.status === status) && (!type || g.type === type));

  const remove = async (g: Group) => {
    const why = groupDeleteBlocker(db, g);
    if (why) return void toast.error(why);
    if (!(await confirm({ title: `Delete group ${g.name}?`, description: "Its members are released from the group. This cannot be undone.", confirmLabel: "Delete", tone: "danger" }))) return;
    run(() => useDB.getState().update((d) => {
      deleteGroup(d, g.id);
      return true;
    }), "Group deleted");
  };

  const columns: Column<Group>[] = [
    { id: "code", header: "Code", accessor: (g) => g.code, cell: (g) => <code className="text-[13px]">{g.code}</code> },
    { id: "name", header: "Group name", accessor: (g) => g.name, cell: (g) => <Link href={`/groups/${g.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:text-primary">{g.name}</Link> },
    { id: "type", header: "Type", accessor: (g) => g.type, cell: (g) => <Badge>{g.type}</Badge> },
    { id: "members", header: "Members", accessor: (g) => g.memberIds.length, align: "right" },
    { id: "formed", header: "Formation", accessor: (g) => g.formed, cell: (g) => dshow(g.formed) },
    { id: "meeting", header: "Meeting", accessor: (g) => `${g.meetingFreq}${g.meetingDay ? ` (${g.meetingDay})` : ""}` },
    { id: "agent", header: "Agent", accessor: (g) => staffName(db, g.agentId) },
    { id: "savings", header: "Savings", accessor: (g) => groupSavingsTotal(db, g), cell: (g) => inr(groupSavingsTotal(db, g)), align: "right" },
    { id: "status", header: "Status", accessor: (g) => g.status, cell: (g) => <StatusBadge status={g.status} /> },
    {
      id: "actions",
      header: "Actions",
      noExport: true,
      sortable: false,
      align: "right",
      cell: (g) => (
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${g.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/groups/${g.id}`}><Eye className="size-4" /> Open</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/groups/${g.id}/edit`}><Pencil className="size-4" /> Edit</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setScheduling(g)}>
                <CalendarClock className="size-4" /> Meeting schedule
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem danger onSelect={() => void remove(g)}>
                <Trash2 className="size-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const filterCls = "h-8 w-36 text-[13px]";
  return (
    <>
      <PageHeader
        title="Groups"
        description="Self-help (SHG) and joint-liability (JLG) groups."
        actions={
          <Button asChild>
            <Link href="/groups/new"><Plus /> New group</Link>
          </Button>
        }
      />
      <Card className="p-4">
        <DataTable
          name="groups"
          rows={rows}
          columns={columns}
          getRowId={(g) => g.id}
          onRowClick={(g) => router.push(`/groups/${g.id}`)}
          searchPlaceholder="Search group name or code…"
          toolbar={
            <>
              <Select value={branch} onValueChange={setBranch} placeholder="All branches" options={db.branches.map((b) => ({ value: b.id, label: b.name }))} className={filterCls} aria-label="Filter by branch" />
              <Select value={status} onValueChange={setStatus} placeholder="All statuses" options={["Active", "Inactive"].map((x) => ({ value: x, label: x }))} className={filterCls} aria-label="Filter by status" />
              <Select value={type} onValueChange={setType} placeholder="All types" options={["JLG", "SHG"].map((x) => ({ value: x, label: x }))} className={filterCls} aria-label="Filter by type" />
            </>
          }
          empty={
            <EmptyState
              icon={Users}
              title={db.groups.length ? "No groups match these filters" : "No groups yet"}
              description={db.groups.length ? "Change the filters or clear the search." : "Create a group of members to run meetings, savings and group loans."}
              action={db.groups.length ? undefined : <Button asChild><Link href="/groups/new"><Plus /> New group</Link></Button>}
            />
          }
        />
      </Card>
      <MeetingScheduleDialog group={scheduling} onClose={() => setScheduling(null)} />
    </>
  );
}
