import type { DB, Staff } from "@/lib/types";
import { addDays, dshow } from "@/lib/utils";
import { branchName } from "@/lib/engine";
import { escapeHtml } from "@/lib/print";
import { sanitizeHtml } from "./html";
import { DOC_TYPES, type DocType, type LetterTemplate } from "./types";

export const DEFAULT_TEMPLATES: Record<DocType, string> = {
  "Appointment Letter": `<p><b>Sub: Appointment as {{Designation}} — Engagement Terms</b></p><p>Dear {{StaffName}},</p><p>With reference to your application and our subsequent discussions, we are pleased to formally appoint you as <b>{{Designation}}</b> at {{CompanyName}}, posted at the {{Branch}} branch with effect from {{JoiningDate}}, on the terms set out below.</p><p>Your gross monthly compensation will be ₹ {{MonthlySalary}}, subject to applicable statutory deductions. You will be governed by the prevailing HR policies of the Company.</p><p>Yours sincerely,<br>For {{CompanyName}}</p>`,
  "Confirmation Letter": `<p><b>Sub: Confirmation of Employment</b></p><p>Dear {{StaffName}},</p><p>We are pleased to confirm your employment as <b>{{Designation}}</b> at {{CompanyName}} with effect from {{ConfirmationDate}}, following the satisfactory completion of your probation.</p><p>Yours sincerely,<br>For {{CompanyName}}</p>`,
  "Experience Letter": `<p><b>Sub: Experience Certificate</b></p><p>This is to certify that {{StaffName}} worked with {{CompanyName}} as <b>{{Designation}}</b> from {{JoiningDate}} to {{LastWorkingDate}}. Their conduct and performance during this period were satisfactory. We wish them success in future endeavours.</p><p>For {{CompanyName}}</p>`,
  "Offer Letter": `<p><b>Sub: Job Offer — {{Designation}}</b></p><p>Dear {{StaffName}},</p><p>Further to your recent interview and discussions, we are delighted to extend this offer of employment for the role of <b>{{Designation}}</b> with {{CompanyName}}, based out of our {{Branch}} office.</p><ul><li>Remuneration: gross annual CTC ₹ {{AnnualCTC}}, payable monthly.</li><li>Date of joining: {{JoiningDate}}</li></ul><p>This offer is valid up to {{TodayPlus7}}. To confirm acceptance, please return a duly signed copy of this letter.</p><p>Yours sincerely,<br>For {{CompanyName}}</p>`,
  "Relieving Letter": `<p><b>Sub: Relieving Letter</b></p><p>Dear {{StaffName}},</p><p>This is to confirm that you have been relieved from your duties as <b>{{Designation}}</b> at {{CompanyName}} with effect from {{LastWorkingDate}}. We thank you for your service and wish you the very best.</p><p>For {{CompanyName}}</p>`,
};

export const TOKENS = ["StaffName", "StaffAddress", "EmployeeCode", "Designation", "JoiningDate", "Branch", "CompanyName", "CompanyAddress", "Today", "TodayPlus7"];

const defaultTemplate = (t: DocType): LetterTemplate => ({ name: `Default ${t}`, html: DEFAULT_TEMPLATES[t], status: "Active", updated: "" });

/** Stored templates, with a default for every type that has none yet. */
export function templatesOf(db: DB): Record<DocType, LetterTemplate> {
  const out = {} as Record<DocType, LetterTemplate>;
  for (const t of DOC_TYPES) out[t] = (db.letterTpl?.[t] as LetterTemplate | undefined) ?? defaultTemplate(t);
  return out;
}

const salary = (s: Staff) => {
  const p = s.sal;
  if (!p) return "";
  const other = typeof p.other === "number" ? p.other : 0;
  return String(p.basic + p.hra + p.conv + p.med + other);
};

/** Replaces {{Tokens}}; unknown or empty tokens become highlighted [Label] placeholders. */
export function fillTemplate(db: DB, html: string, s: Staff): string {
  const co = db.company;
  const v: Record<string, string | undefined> = {
    StaffName: s.name,
    StaffAddress: s.address,
    EmployeeCode: s.code ?? "",
    Designation: s.designation,
    JoiningDate: s.joined ? dshow(s.joined) : "",
    Branch: branchName(db, s.branchId),
    CompanyName: co.name,
    CompanyAddress: [co.address, co.city].filter(Boolean).join(", "),
    Today: dshow(db.businessDate),
    TodayPlus7: dshow(addDays(db.businessDate, 7)),
    MonthlySalary: salary(s),
    AnnualCTC: s.ctc ? String(s.ctc * 12) : "",
  };
  const filled = sanitizeHtml(html).replace(/\{\{(\w+)\}\}/g, (_m, k: string) =>
    v[k] ? escapeHtml(v[k]) : `<mark class="ph">[${k.replace(/([a-z])([A-Z])/g, "$1 $2")}]</mark>`,
  );
  return sanitizeHtml(filled);
}
