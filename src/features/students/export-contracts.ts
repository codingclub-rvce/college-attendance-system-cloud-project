import { z } from "zod";
import { StudentFilters } from "./contracts";

export const EXPORT_COLUMNS = {
  record_id: "Record ID",
  full_name: "Full name",
  usn: "USN",
  student_id: "Student ID",
  department: "Department",
  semester: "Semester",
  section: "Section",
  graduation_year: "Graduation year",
  status: "Enrollment status",
  email: "Email",
  phone: "Phone",
  archived_at: "Archived at (UTC)",
} as const;

export type ExportColumn = keyof typeof EXPORT_COLUMNS;
export const EXPORT_KEYS = Object.keys(EXPORT_COLUMNS) as ExportColumn[];
export const DEFAULT_EXPORT_COLUMNS: ExportColumn[] = [
  "full_name",
  "usn",
  "student_id",
  "department",
  "semester",
  "section",
  "graduation_year",
  "status",
];

export const ExportInput = z
  .object({
    filters: StudentFilters,
    columns: z
      .array(
        z.custom<ExportColumn>(
          (value) => typeof value === "string" && Object.hasOwn(EXPORT_COLUMNS, value),
        ),
      )
      .min(1)
      .max(EXPORT_KEYS.length)
      .refine((values) => new Set(values).size === values.length, "Select each column once."),
  })
  .strict();
