"use client";

import { useState, type ReactNode } from "react";
import { RosterDialog } from "@/features/students/roster-dialog";

export function AttendeeDetails({ name, children }: { name: string; children: ReactNode }) {
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <button
        type="button"
        className="roster-action"
        aria-label={`View details for ${name}`}
        onClick={(event) => setTrigger(event.currentTarget)}
      >
        Details
      </button>
      {trigger && (
        <RosterDialog
          title={name}
          label={`Attendance details for ${name}`}
          onCancel={() => setTrigger(null)}
          returnFocus={trigger}
        >
          {children}
        </RosterDialog>
      )}
    </>
  );
}
