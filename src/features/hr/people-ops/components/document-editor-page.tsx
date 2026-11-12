"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eraser, FileDown, Mail, Printer, TriangleAlert, CircleCheck } from "lucide-react";
import { toast } from "sonner";
import { printDocument } from "@/lib/print";
import { useData } from "@/lib/store";
import { isIso, uid } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { commit } from "../lib/commit";
import { countPlaceholders, htmlToText, printableHtml, sanitizeHtml, unmark } from "../lib/html";
import { fillTemplate, templatesOf } from "../lib/letters";
import { DOC_TYPES, type DocType, type StaffDoc } from "../lib/types";
import { RichEditor, type RichEditorHandle } from "./rich-editor";

export function DocumentEditorPage({ id }: { id?: string }) {
  const db = useData();
  const existing = id ? ((db.docs as StaffDoc[] | undefined) ?? []).find((d) => d.id === id) : undefined;
  if (id && !existing) {
    return (
      <>
        <PageHeader title="Staff document" backHref="/documents" />
        <Card>
          <EmptyState icon={FileDown} title="Document not found" description="It may have been deleted." action={<Button asChild variant="outline"><Link href="/documents">Back to documents</Link></Button>} />
        </Card>
      </>
    );
  }
  return <Editor existing={existing} />;
}

function Editor({ existing }: { existing?: StaffDoc }) {
  const db = useData();
  const router = useRouter();
  const editor = React.useRef<RichEditorHandle>(null);
  const [staffId, setStaffId] = React.useState(existing?.staffId ?? (db.nav?.docS as string | undefined) ?? "");
  const [type, setType] = React.useState<DocType>(existing?.type ?? "Offer Letter");
  const [title, setTitle] = React.useState(existing?.title ?? "");
  const [date, setDate] = React.useState(existing?.date ?? db.businessDate);
  const [remarks, setRemarks] = React.useState(existing?.remarks ?? "");
  const [html, setHtml] = React.useState(existing ? sanitizeHtml(existing.html) : "");
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const staff = db.staff.find((s) => s.id === staffId);
  const text = htmlToText(html);
  const open = countPlaceholders(html);
  const ready = open === 0 && text.length > 0;

  const loadTemplate = () => {
    if (!staff) {
      setErrors((e) => ({ ...e, staff: "Select a staff member first" }));
      toast.error("Select a staff member first");
      return;
    }
    editor.current?.setHtml(fillTemplate(db, templatesOf(db)[type].html, staff));
    if (!title) setTitle(`${type} — ${staff.name}`);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!staff) err.staff = "Select a staff member";
    if (!title.trim()) err.title = "Enter a document title";
    if (!isIso(date)) err.date = "Enter the issue date";
    if (!text) err.content = "Document content is empty";
    setErrors(err);
    if (Object.keys(err).length) {
      if (err.content) toast.error(err.content);
      return;
    }
    const ok = commit(
      (d) => {
          const docs = (d.docs ??= []) as StaffDoc[];
          const rec = existing ? docs.find((x) => x.id === existing.id) : undefined;
          const data = { staffId, type, title: title.trim(), date, remarks, html: sanitizeHtml(html) };
          if (rec) Object.assign(rec, data);
          else docs.push({ id: uid(), ...data });
          (d.nav ??= {}).docS = staffId;
      },
      "Document saved",
    );
    if (ok) router.push("/documents");
  };

  const mailto = `mailto:${staff?.email ?? ""}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`;

  return (
    <>
      <PageHeader title={existing ? "Edit staff document" : "Create staff document"} description="Pick a staff member and type, load the template and complete any highlighted placeholders." backHref="/documents" />
      <form onSubmit={save} noValidate className="space-y-4">
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Staff member" required error={errors.staff}>
              <Select value={staffId} onValueChange={setStaffId} placeholder="Select staff" aria-invalid={!!errors.staff} aria-label="Staff member" options={db.staff.filter((s) => s.active || s.id === staffId).map((s) => ({ value: s.id, label: s.name }))} />
            </Field>
            <Field label="Document type" required>
              <Select value={type} onValueChange={(v) => setType(v as DocType)} aria-label="Document type" options={DOC_TYPES.map((t) => ({ value: t, label: t }))} />
            </Field>
            <Field label="Document title" required error={errors.title}>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Offer Letter — Jan 2026" aria-invalid={!!errors.title} aria-label="Document title" />
            </Field>
            <Field label="Issue date" required error={errors.date}>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} aria-label="Issue date" />
            </Field>
            <Field label="Remarks" className="sm:col-span-2">
              <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} aria-label="Remarks" />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Document content"
            actions={<Button type="button" variant="outline" size="sm" onClick={loadTemplate}><FileDown /> Load template</Button>}
          />
          <CardContent className="space-y-3">
            {open ? (
              <Alert tone="warning" title={`${open} placeholder${open === 1 ? "" : "s"} still need to be filled in`}>
                They are highlighted in yellow. Email is disabled until all are replaced.
              </Alert>
            ) : (
              <Alert tone="success" title={text ? "No unfilled placeholders - ready to issue." : "Load a template or write the letter below."} />
            )}
            <RichEditor
              ref={editor}
              defaultHtml={existing?.html ?? ""}
              onChange={setHtml}
              extraTools={
                <Button type="button" size="sm" variant="ghost" disabled={!open} onClick={() => editor.current?.setHtml(unmark(html))}>
                  <Eraser /> Clean highlights
                </Button>
              }
            />
            {errors.content && <p role="alert" className="text-xs text-danger">{errors.content}</p>}
          </CardContent>
        </Card>

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/95 p-3 backdrop-blur">
          <Button type="submit">Save document</Button>
          <Button type="button" variant="outline" onClick={() => printDocument(db, title || "Document", printableHtml(html))} disabled={!text}>
            <Printer /> Print
          </Button>
          {ready ? (
            <Button asChild variant="outline"><a href={mailto}><Mail /> Email</a></Button>
          ) : (
            <Button type="button" variant="outline" disabled title="Fill every placeholder first"><Mail /> Email</Button>
          )}
          <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            {open ? <TriangleAlert className="size-4 text-warning" /> : <CircleCheck className="size-4 text-success" />}
            {open} placeholder{open === 1 ? "" : "s"} remaining
          </span>
        </div>
      </form>
    </>
  );
}
