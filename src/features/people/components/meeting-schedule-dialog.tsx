"use client";

import * as React from "react";
import { toast } from "sonner";
import { run } from "@/lib/actions";
import { useDB } from "@/lib/store";
import type { Group } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { WEEKDAYS, saveMeetingSchedule, type ScheduleValues } from "../lib/groups";

export function MeetingScheduleDialog({ group, onClose }: { group: Group | null; onClose: () => void }) {
  return (
    <Dialog open={!!group} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{group && <ScheduleForm group={group} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ScheduleForm({ group, onClose }: { group: Group; onClose: () => void }) {
  const [v, setV] = React.useState<ScheduleValues>({ meetingFreq: group.meetingFreq, meetingDay: group.meetingDay, meetingTime: group.meetingTime, venue: group.venue });
  const set = (k: keyof ScheduleValues, val: string) => setV((x) => ({ ...x, [k]: val }));
  const save = () => {
    if (run(() => useDB.getState().update((d) => {
      saveMeetingSchedule(d, group.id, v);
      return true;
    }))) {
      toast.success("Meeting schedule saved");
      onClose();
    }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Meeting schedule</DialogTitle>
        <DialogDescription>{group.name}</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Frequency">
          <Select aria-label="Frequency" value={v.meetingFreq} onValueChange={(x) => set("meetingFreq", x)} options={["Weekly", "Fortnightly", "Monthly"].map((x) => ({ value: x, label: x }))} />
        </Field>
        <Field label="Day">
          <Select aria-label="Day" value={v.meetingDay} onValueChange={(x) => set("meetingDay", x)} placeholder="Select day" options={WEEKDAYS.map((x) => ({ value: x, label: x }))}>
            {v.meetingDay && !WEEKDAYS.includes(v.meetingDay) && <option value={v.meetingDay}>{v.meetingDay}</option>}
          </Select>
        </Field>
        <Field label="Time">
          <Input aria-label="Time" type="time" value={v.meetingTime} onChange={(e) => set("meetingTime", e.target.value)} />
        </Field>
        <Field label="Venue">
          <Input aria-label="Venue" value={v.venue} onChange={(e) => set("venue", e.target.value)} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={save}>Save</Button>
      </DialogFooter>
    </>
  );
}
