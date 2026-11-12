/* KYC review used before releasing cash: identity numbers plus a set of uploaded documents kept on the member (`kycDocs`). */
import type { DB } from "@/lib/types";
import type { KycMember } from "@/lib/domain/loan-requests";

export const KYC_DOCS: [string, string][] = [
  ["photo", "Photo"], ["aadF", "Aadhaar (front)"], ["aadB", "Aadhaar (back)"], ["pan", "PAN"],
  ["addr", "Address proof"], ["voter", "Voter ID"], ["house", "House photo (required)"], ["income", "Income proof"],
];

const MAX_PDF = 1.5e6;
const MAX_IMAGE = 15e6;

/** Reads an image (shrunk to at most 800px as JPEG) or a small PDF as a data URL. Rejects with a readable message. */
export function readKycFile(file: File): Promise<string> {
  const isPdf = file.type === "application/pdf";
  if (!isPdf && !file.type.startsWith("image/")) return Promise.reject(new Error("Only image or PDF files can be attached"));
  if (file.size > (isPdf ? MAX_PDF : MAX_IMAGE)) return Promise.reject(new Error(isPdf ? "PDF is too large (maximum 1.5 MB)" : "Image is too large (maximum 15 MB)"));
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error("Could not read the file"));
    const reader = new FileReader();
    reader.onerror = fail;
    reader.onload = () => {
      const raw = String(reader.result);
      if (isPdf) return resolve(raw);
      const img = new Image();
      img.onerror = () => resolve(raw);
      img.onload = () => {
        const k = Math.min(1, 800 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * k));
        canvas.height = Math.max(1, Math.round(img.height * k));
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export interface KycForm { status: string; aadhaar: string; pan: string; docs: Record<string, string> }

/** Validates and stores the KYC review on the member. Throws a readable message when invalid. */
export function saveKyc(d: DB, memberId: string, v: KycForm) {
  const m = d.members.find((x) => x.id === memberId) as KycMember | undefined;
  if (!m) throw new Error("Member not found");
  const aadhaar = v.aadhaar.trim();
  const pan = v.pan.trim().toUpperCase();
  if (aadhaar && !/^\d{12}$/.test(aadhaar)) throw new Error("Aadhaar must be exactly 12 digits");
  if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) throw new Error("PAN format must be like ABCDE1234F");
  if (v.status === "Verified" && !v.docs.house) throw new Error("A house verification photo is required before KYC can be set to Verified");
  m.kycDocs = v.docs;
  if (aadhaar) {
    m.aadhaarFull = aadhaar;
    m.aadhaar = "****" + aadhaar.slice(-4);
  }
  if (pan) m.pan = pan;
  m.kyc = v.status;
}
