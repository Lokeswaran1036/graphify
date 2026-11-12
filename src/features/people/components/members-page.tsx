"use client";

import { Can } from "@/components/ui/can";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, MoreHorizontal, Pencil, Plus, Power, Trash2, UserPlus } from "lucide-react";
import { useData } from "@/lib/store";
import { branchName } from "@/lib/engine";
import type { Member } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/feedback";
import { CheckboxField, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menu";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";
import { MemberAvatar } from "./member-avatar";
import { useMemberActions } from "./use-member-actions";

type StatusFilter = "active" | "inactive" | "all";

export function MembersPage() {
  const db = useData();
  const router = useRouter();
  const { toggleActive, remove } = useMemberActions();
  const [status, setStatus] = React.useState<StatusFilter>("active");
  const [noPhoto, setNoPhoto] = React.useState(false);

  const rows = db.members.filter((m) => (status === "all" || (status === "inactive" ? !m.active : m.active)) && (!noPhoto || !m.photo));

  const columns: Column<Member>[] = [
    {
      id: "name",
      header: "Member",
      accessor: (m) => m.name,
      cell: (m) => (
        <Link href={`/members/${m.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-2.5 font-medium hover:text-primary">
          <MemberAvatar member={m} />
          {m.name}
        </Link>
      ),
    },
    { id: "code", header: "Code", accessor: (m) => m.code },
    { id: "mobile", header: "Mobile", accessor: (m) => m.mobile },
    { id: "aadhaar", header: "Aadhaar", accessor: (m) => m.aadhaar },
    { id: "city", header: "City", accessor: (m) => m.city },
    { id: "kyc", header: "KYC", accessor: (m) => m.kyc, cell: (m) => <StatusBadge status={m.kyc} /> },
    { id: "status", header: "Status", accessor: (m) => (m.active ? "Active" : "Inactive"), cell: (m) => <StatusBadge status={m.active ? "Active" : "Inactive"} /> },
    { id: "branch", header: "Branch", accessor: (m) => branchName(db, m.branchId) },
    {
      id: "actions",
      header: "Actions",
      noExport: true,
      sortable: false,
      align: "right",
      cell: (m) => (
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/members/${m.id}`}><Eye className="size-4" /> View profile</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/members/${m.id}/edit`}><Pencil className="size-4" /> Edit</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => toggleActive(m)}>
                <Power className="size-4" /> {m.active ? "Mark inactive" : "Activate"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem danger onSelect={() => void remove(m)}>
                <Trash2 className="size-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Members"
        description={`${rows.length} ${rows.length === 1 ? "member" : "members"} in the registry.`}
        actions={
          <Can perm="member.manage">
            <Button asChild>
              <Link href="/members/new"><Plus /> Add member</Link>
            </Button>
          </Can>
        }
      />
      <Card className="p-4">
        <DataTable
          name="members"
          rows={rows}
          columns={columns}
          getRowId={(m) => m.id}
          onRowClick={(m) => router.push(`/members/${m.id}`)}
          searchPlaceholder="Search name, mobile, Aadhaar, code…"
          toolbar={
            <>
              <CheckboxField label="Missing photo" checked={noPhoto} onCheckedChange={(v) => setNoPhoto(v === true)} className="mr-1 items-center" />
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as StatusFilter)}
                options={[{ value: "active", label: "Active only" }, { value: "inactive", label: "Inactive only" }, { value: "all", label: "All members" }]}
                className="h-8 w-36 text-[13px]"
                aria-label="Filter by status"
              />
            </>
          }
          empty={
            <EmptyState
              icon={UserPlus}
              title={db.members.length ? "No members match these filters" : "No members registered yet"}
              description={db.members.length ? "Change the status filter or clear the search." : "Register your first member to start building groups and loans."}
              action={db.members.length ? undefined : <Button asChild><Link href="/members/new"><Plus /> Add member</Link></Button>}
            />
          }
        />
      </Card>
    </>
  );
}
