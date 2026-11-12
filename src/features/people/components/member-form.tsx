"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Check } from "lucide-react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useData, useDB } from "@/lib/store";
import type { Member } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Grid, PageHeader } from "@/components/ui/page";
import { FormActionBar } from "./form-action-bar";
import { MemberAvatar } from "./member-avatar";
import { AADHAAR_VALID_RE, PAN_RE, memberToValues, saveMember, validateMember, type MemberErrors, type MemberValues } from "../lib/members";

const PHOTO_SIZE = 240;

/** Shrinks an image file to at most 240px on its longest side and returns a JPEG data URL. */
function resizePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The image could not be read"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("This file is not a valid image"));
      img.onload = () => {
        const k = PHOTO_SIZE / Math.max(img.width, img.height, PHOTO_SIZE);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.7));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function MemberForm({ member }: { member?: Member }) {
  const db = useData();
  const router = useRouter();
  const [v, setV] = React.useState<MemberValues>(() => memberToValues(member, db.branches.find((b) => b.active)?.id ?? db.branches[0]?.id ?? ""));
  const [photo, setPhoto] = React.useState(member?.photo ?? "");
  const [errors, setErrors] = React.useState<MemberErrors>({});
  const [hints, setHints] = React.useState<{ pan?: boolean; aadhaar?: boolean }>({});

  const set = <K extends keyof MemberValues>(k: K, val: MemberValues[K]) => {
    setV((x) => ({ ...x, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const onPhoto = async (file?: File) => {
    if (!file) return;
    try {
      setPhoto(await resizePhoto(file));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The image could not be processed");
    }
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const errs = validateMember(db, v, member?.id);
    setErrors(errs);
    const first = Object.values(errs)[0];
    if (first) {
      toast.error(first);
      return;
    }
    const saved = run(() => useDB.getState().update((d) => ({ ...saveMember(d, v, photo, member?.id) })));
    if (!saved) return;
    toast.success(member ? "Member updated" : `Member registered: ${saved.code}`);
    router.push(`/members/${saved.id}`);
  };

  const branches = db.branches.filter((b) => b.active || b.id === v.branchId);
  const pan = v.pan.toUpperCase().trim();
  const aad = v.aadhaar.replace(/\D/g, "");
  const panHint = hints.pan === undefined ? "Format AAAAA9999A" : hints.pan ? "Format valid (offline check)" : "Invalid PAN format (AAAAA9999A)";
  const aadHint =
    hints.aadhaar === undefined
      ? member?.aadhaar
        ? `On file: ${member.aadhaar}. Leave blank to keep it.`
        : "Stored masked after saving"
      : hints.aadhaar
        ? "12-digit format valid"
        : "Aadhaar must be 12 digits";

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        title={member ? "Edit member" : "Add member"}
        description={member ? `${member.name} · ${member.code}` : "Register a new borrower with identity and KYC details."}
        backHref={member ? `/members/${member.id}` : "/members"}
      />
      <div className="space-y-4">
        <Card>
          <CardHeader title="Personal details" />
          <CardContent>
            <Grid cols={3}>
              <Field label="Full name" required error={errors.name}>
                <Input aria-label="Full name" value={v.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} autoComplete="off" />
              </Field>
              <Field label="Mobile" required error={errors.mobile} hint="10 to 12 digits">
                <Input aria-label="Mobile" value={v.mobile} onChange={(e) => set("mobile", e.target.value)} inputMode="numeric" aria-invalid={!!errors.mobile} />
              </Field>
              <Field label="Branch" required error={errors.branchId}>
                <Select aria-label="Branch" value={v.branchId} onValueChange={(x) => set("branchId", x)} options={branches.map((b) => ({ value: b.id, label: b.name }))} placeholder="Select branch" aria-invalid={!!errors.branchId} />
              </Field>
              <Field label="Date of birth" error={errors.dob}>
                <Input aria-label="Date of birth" type="date" value={v.dob} max={db.businessDate} onChange={(e) => set("dob", e.target.value)} aria-invalid={!!errors.dob} />
              </Field>
              <Field label="Gender">
                <Select aria-label="Gender" value={v.gender} onValueChange={(x) => set("gender", x)} placeholder="Select" options={["Female", "Male", "Other"].map((x) => ({ value: x, label: x }))} />
              </Field>
              <Field label="Occupation">
                <Input aria-label="Occupation" value={v.occupation} onChange={(e) => set("occupation", e.target.value)} />
              </Field>
              <Field label="Address" className="md:col-span-2">
                <Input aria-label="Address" value={v.address} onChange={(e) => set("address", e.target.value)} />
              </Field>
              <Field label="City">
                <Input aria-label="City" value={v.city} onChange={(e) => set("city", e.target.value)} />
              </Field>
            </Grid>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Identity and KYC" />
          <CardContent>
            <Grid cols={3}>
              <Field label="PAN" error={errors.pan} hint={panHint}>
                <div className="flex gap-2">
                  <Input aria-label="PAN"
                    value={v.pan}
                    maxLength={10}
                    className="uppercase"
                    onChange={(e) => {
                      set("pan", e.target.value);
                      setHints((h) => ({ ...h, pan: undefined }));
                    }}
                    aria-invalid={!!errors.pan || hints.pan === false}
                  />
                  <Button variant="outline" onClick={() => setHints((h) => ({ ...h, pan: PAN_RE.test(pan) }))}>
                    Verify
                  </Button>
                </div>
              </Field>
              <Field label="Aadhaar (12 digits)" error={errors.aadhaar} hint={aadHint}>
                <div className="flex gap-2">
                  <Input aria-label="Aadhaar (12 digits)"
                    value={v.aadhaar}
                    maxLength={14}
                    inputMode="numeric"
                    onChange={(e) => {
                      set("aadhaar", e.target.value);
                      setHints((h) => ({ ...h, aadhaar: undefined }));
                    }}
                    aria-invalid={!!errors.aadhaar || hints.aadhaar === false}
                  />
                  <Button variant="outline" onClick={() => setHints((h) => ({ ...h, aadhaar: AADHAAR_VALID_RE.test(aad) }))}>
                    Validate
                  </Button>
                </div>
              </Field>
              <Field label="KYC status">
                <Select aria-label="KYC status" value={v.kyc} onValueChange={(x) => set("kyc", x)} options={["Pending", "Verified"].map((x) => ({ value: x, label: x }))} />
              </Field>
            </Grid>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Photo" description="JPG or PNG, resized to 240px and stored on this device." />
          <CardContent className="flex flex-wrap items-center gap-4">
            <MemberAvatar member={{ name: v.name, photo }} className="size-16 text-lg" />
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3 py-2 text-sm font-medium shadow-sm focus-within:ring-4 focus-within:ring-ring/20 hover:bg-muted">
              <Camera className="size-4" /> {photo ? "Replace photo" : "Upload photo"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void onPhoto(e.target.files?.[0])} />
            </label>
            {photo && (
              <Button variant="ghost" size="sm" onClick={() => setPhoto("")}>
                Remove
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <FormActionBar>
        <Button type="submit">
          <Check /> {member ? "Save changes" : "Register member"}
        </Button>
        <Button asChild variant="outline">
          <Link href={member ? `/members/${member.id}` : "/members"}>Cancel</Link>
        </Button>
      </FormActionBar>
    </form>
  );
}
