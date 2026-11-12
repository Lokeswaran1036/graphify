"use client";

import * as React from "react";
import { Pencil, RotateCcw } from "lucide-react";
import { useData } from "@/lib/store";
import { dshort } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { commit } from "../lib/commit";
import { sanitizeHtml } from "../lib/html";
import { DEFAULT_TEMPLATES, TOKENS, templatesOf } from "../lib/letters";
import { DOC_TYPES, type DocType, type LetterTemplate } from "../lib/types";

export function TemplatesPage() {
  const db = useData();
  const tpls = templatesOf(db);
  const [editing, setEditing] = React.useState<DocType | null>(null);

  const columns: Column<DocType>[] = [
    { id: "type", header: "Type", accessor: (t) => t, cell: (t) => <Badge tone="primary">{t}</Badge> },
    { id: "name", header: "Template name", accessor: (t) => tpls[t].name },
    { id: "status", header: "Status", accessor: (t) => tpls[t].status, cell: (t) => <Badge tone="success" dot>{tpls[t].status}</Badge> },
    { id: "updated", header: "Last updated", accessor: (t) => tpls[t].updated, cell: (t) => (tpls[t].updated ? dshort(tpls[t].updated) : "—"), exportValue: (t) => (tpls[t].updated ? dshort(tpls[t].updated) : "") },
    { id: "edit", header: "", noExport: true, align: "right", cell: (t) => <Button size="sm" variant="outline" onClick={() => setEditing(t)}><Pencil /> Edit</Button> },
  ];

  return (
    <>
      <PageHeader title="Letter templates" description="The wording used when HR creates offer, appointment, confirmation, relieving and experience letters." />
      <Card className="mb-4">
        <DataTable columns={columns} rows={[...DOC_TYPES]} name="letter-templates" searchable={false} pageSize={10} getRowId={(t) => t} />
      </Card>
      <Card>
        <CardContent className="space-y-2 text-[13px] text-muted-foreground">
          <p>
            Available tokens, replaced automatically when HR creates a staff document:{" "}
            {TOKENS.map((t) => (
              <code key={t} className="mr-1.5 rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">{`{{${t}}}`}</code>
            ))}
          </p>
          <p>
            Any other token (for example salary, dates or reporting manager) becomes a highlighted <mark className="rounded-sm bg-warning-soft px-0.5 text-foreground">[Label]</mark> placeholder. The document cannot be emailed until all are replaced.
          </p>
        </CardContent>
      </Card>
      {editing && <EditDialog key={editing} type={editing} current={tpls[editing]} onClose={() => setEditing(null)} />}
    </>
  );
}

function EditDialog({ type, current, onClose }: { type: DocType; current: LetterTemplate; onClose: () => void }) {
  const [name, setName] = React.useState(current.name);
  const [body, setBody] = React.useState(current.html);
  const [error, setError] = React.useState("");

  const save = () => {
    if (!body.trim()) {
      setError("Template body cannot be empty");
      return;
    }
    const ok = commit(
      (d) => {
          const all = (d.letterTpl ??= {});
          all[type] = { ...current, name: name || current.name, html: sanitizeHtml(body), updated: d.businessDate } satisfies LetterTemplate;
      },
      "Template saved",
    );
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Edit — {type}</DialogTitle>
          <DialogDescription>Use {"{{Tokens}}"} for values filled from the staff record. Unsafe markup is removed on save.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Field label="Template name">
            <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Template name" />
          </Field>
          <Field label="Body (HTML, use {{Tokens}})" error={error}>
            <Textarea value={body} onChange={(e) => { setBody(e.target.value); setError(""); }} rows={14} className="font-mono text-xs" aria-invalid={!!error} aria-label="Template body" />
          </Field>
        </DialogBody>
        <DialogFooter className="justify-between">
          <Button type="button" variant="outline" onClick={() => { setBody(DEFAULT_TEMPLATES[type]); setError(""); }}><RotateCcw /> Restore default</Button>
          <span className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" onClick={save}>Save</Button>
          </span>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
