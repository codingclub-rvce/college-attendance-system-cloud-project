import type { ReactNode } from "react";
import { WebsiteShell } from "../website-shell";
import { FacultyChrome } from "./faculty-chrome";

export function FacultyShell({
  children,
  facultyName,
}: {
  children: ReactNode;
  facultyName?: string;
}) {
  return (
    <WebsiteShell>
      <FacultyChrome facultyName={facultyName}>{children}</FacultyChrome>
    </WebsiteShell>
  );
}
