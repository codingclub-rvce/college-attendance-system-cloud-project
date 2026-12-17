"use client";

import { ScheduleCourseForm } from "./schedule-course-form";
import { SheetDrawer } from "@/features/faculty-ui/drawer";
import { CalendarPlusIcon } from "@phosphor-icons/react";

export function ScheduleCourseDrawer() {
  return (
    <SheetDrawer
      trigger="Schedule course"
      icon={CalendarPlusIcon}
      title="Schedule weekly course"
      description="Create a recurring weekly class timetable and enroll matching students."
    >
      {(close) => <ScheduleCourseForm onCreated={close} />}
    </SheetDrawer>
  );
}
