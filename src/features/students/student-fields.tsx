import type { ReactNode } from "react";
import { ALLOWED_DEPARTMENTS, SEMESTERS } from "@/lib/college-fields";
import { STUDENT_LABELS, type StudentInput, type StudentRecord } from "./contracts";
import { ReportSelect } from "@/features/reports/report-fields";

export type StudentFieldErrors = Partial<Record<keyof StudentInput | "reason", string>>;

export function StudentFields({
  student,
  errors,
  onFieldChange,
}: {
  student?: StudentRecord;
  errors: StudentFieldErrors;
  onFieldChange: (name: keyof StudentFieldErrors) => void;
}) {
  const props = (name: keyof StudentInput | "reason") => ({
    id: `student-${name}`,
    name,
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `student-${name}-error` : undefined,
  });
  const field = (name: keyof StudentInput, element: ReactNode, selfLabeled = false) =>
    selfLabeled ? (
      <div key={name}>
        {element}
        {errors[name] && (
          <span id={`student-${name}-error`} className="website-error">
            {errors[name]}
          </span>
        )}
      </div>
    ) : (
      <label htmlFor={`student-${name}`} key={name}>
        {STUDENT_LABELS[name]}
        {element}
        {errors[name] && (
          <span id={`student-${name}-error`} className="website-error">
            {errors[name]}
          </span>
        )}
      </label>
    );

  return (
    <>
      <div className="website-time-fields">
        {field(
          "fullName",
          <input
            {...props("fullName")}
            defaultValue={student?.fullName}
            maxLength={160}
            autoComplete="name"
            placeholder="Enter full name"
            required
          />,
        )}
        {field(
          "usn",
          <input
            {...props("usn")}
            defaultValue={student?.usn ?? ""}
            placeholder="e.g. 1RV24IS001"
            maxLength={64}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />,
        )}
        {field(
          "studentId",
          <input
            {...props("studentId")}
            defaultValue={student?.studentId}
            placeholder="e.g. RVCE24BIS001"
            maxLength={64}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            required
          />,
        )}
        {field(
          "department",
          <ReportSelect
            {...props("department")}
            label={STUDENT_LABELS.department}
            defaultValue={student?.department ?? ""}
            onValueChange={() => onFieldChange("department")}
            options={[
              { value: "", label: "Select department" },
              ...ALLOWED_DEPARTMENTS.map((value) => ({ value, label: value })),
            ]}
          />,
          true,
        )}
        {field(
          "semester",
          <ReportSelect
            {...props("semester")}
            label={STUDENT_LABELS.semester}
            defaultValue={String(student?.semester ?? "")}
            onValueChange={() => onFieldChange("semester")}
            options={[
              { value: "", label: "Not specified" },
              ...SEMESTERS.map((s) => ({ value: String(s), label: `Semester ${s}` })),
            ]}
          />,
          true,
        )}
        {field(
          "section",
          <input
            {...props("section")}
            defaultValue={student?.section ?? ""}
            placeholder="e.g. A"
            maxLength={10}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />,
        )}
        {field(
          "graduationYear",
          <input
            {...props("graduationYear")}
            type="number"
            min={1}
            max={32767}
            placeholder="e.g. 2028"
            defaultValue={student?.graduationYear ?? ""}
          />,
        )}
        {field(
          "email",
          <input
            {...props("email")}
            type="email"
            maxLength={254}
            autoComplete="email"
            placeholder="student@rvce.edu.in"
            defaultValue={student?.email ?? ""}
          />,
        )}
        {field(
          "phone",
          <input
            {...props("phone")}
            type="tel"
            maxLength={40}
            autoComplete="tel"
            defaultValue={student?.phone ?? ""}
          />,
        )}
        {field(
          "status",
          <ReportSelect
            {...props("status")}
            label={STUDENT_LABELS.status}
            defaultValue={student?.status ?? "enrolled"}
            onValueChange={() => onFieldChange("status")}
            options={[
              { value: "enrolled", label: "Enrolled" },
              { value: "inactive", label: "Inactive" },
            ]}
          />,
          true,
        )}
      </div>
      <p className="website-muted">
        Full name and College Student ID are required. Add USN, department, semester, and section so
        the student can be matched automatically to weekly courses.
      </p>
      {student && (
        <label htmlFor="student-reason">
          Reason for these edits
          <textarea {...props("reason")} maxLength={500} rows={3} required />
          {errors.reason && (
            <span className="website-error" id="student-reason-error">
              {errors.reason}
            </span>
          )}
        </label>
      )}
    </>
  );
}
