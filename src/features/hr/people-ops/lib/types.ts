export type TransferStatus = "Pending" | "Approved" | "Rejected";

export interface Transfer {
  id: string;
  staffId: string;
  from: string;
  to: string;
  date: string;
  type: "Permanent" | "Temporary";
  reason: string;
  by: string;
  status: TransferStatus;
  reverted?: boolean;
}

export const DOC_TYPES = ["Appointment Letter", "Confirmation Letter", "Experience Letter", "Offer Letter", "Relieving Letter"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export interface StaffDoc {
  id: string;
  staffId: string;
  type: DocType;
  title: string;
  date: string;
  remarks?: string;
  html: string;
}

export interface LetterTemplate {
  name: string;
  html: string;
  status: string;
  updated: string;
}

export interface LeaveType {
  id: string;
  name: string;
  max: number;
  paid: boolean;
  active: boolean;
}

export type LeaveStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";

export interface Leave {
  id: string;
  staffId: string;
  typeId: string;
  from: string;
  to: string;
  half: boolean;
  days: number;
  reason: string;
  status: LeaveStatus;
  applied: string;
  by?: string;
}
