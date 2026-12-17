import type { ReactNode } from "react";
import { FacultyBoot, FacultyTransition, type LoadingShape } from "./faculty-feedback";

type FacultySection = "home" | "classes" | "students" | "reports" | "cloud" | "settings";

export function FacultyWorkspace({
  title,
  section,
  children,
  loading = false,
  shape,
}: {
  title: string;
  section: FacultySection;
  children: ReactNode;
  loading?: boolean;
  shape?: LoadingShape;
}) {
  const skeleton: LoadingShape =
    shape ??
    (section === "reports"
      ? "report"
      : section === "students"
        ? "students"
        : section === "settings"
          ? "form"
          : "cards");
  return (
    <>
      <h1
        className={
          ["Classes", "Students", "Reports", "Cloud Map", "Settings"].includes(title)
            ? "website-admin-title sr-only"
            : "website-admin-title"
        }
      >
        {title}
      </h1>
      {loading ? (
        <div className="website-admin-content">{children}</div>
      ) : (
        <FacultyTransition className="website-admin-content">
          <FacultyBoot shape={skeleton}>{children}</FacultyBoot>
        </FacultyTransition>
      )}
    </>
  );
}
