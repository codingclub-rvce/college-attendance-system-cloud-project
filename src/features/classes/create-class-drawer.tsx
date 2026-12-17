"use client";

import { CreateClassForm } from "./create-class-form";
import { SheetDrawer } from "@/features/faculty-ui/drawer";
import { PlusIcon } from "@phosphor-icons/react";

export function CreateClassDrawer({
  courses = [],
}: {
  courses?: { id: string; code: string; title: string }[];
}) {
  return (
    <SheetDrawer
      trigger="New class"
      icon={PlusIcon}
      title="New class session"
      description="Schedule a single class or extra lecture. Times use IST."
    >
      {(close) => <CreateClassForm courses={courses} onCreated={close} />}
    </SheetDrawer>
  );
}
