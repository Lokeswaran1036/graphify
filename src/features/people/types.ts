export interface CgtAttendance {
  at: boolean;
  sc: number | null;
  rm: string;
}

export type CgtStatus = "Scheduled" | "Conducted" | "Passed" | "Failed" | "Cancelled";

export interface CgtSession {
  id: string;
  no: string;
  groupId: string;
  date: string;
  trainer: string;
  venue: string;
  notes: string;
  status: CgtStatus;
  att: Record<string, CgtAttendance>;
  trainerNotes?: string;
  conductedOn?: string;
  grt?: { result: "PASS" | "FAIL"; date: string; by: string; pn: string; rm: string };
}
