import type { ReactNode } from "react";
import { optionalFacultySession } from "@/lib/server/faculty-page";
import { FacultyShell } from "./faculty-shell";

export default async function FacultyLayout({ children }: { children: ReactNode }) {
  const auth = await optionalFacultySession();
  return <FacultyShell facultyName={auth?.session.faculty.fullName}>{children}</FacultyShell>;
}
