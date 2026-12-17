import { z } from "zod";
import { ALLOWED_DEPARTMENTS } from "@/lib/college-fields";
import { parseRfc3339Instant } from "@/features/classes/contracts";
import { nonemptyParams, StudentFilters } from "@/features/students/contracts";

const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => !value.startsWith("0000-"), "Enter a year greater than zero.")
  .refine((value) => parseRfc3339Instant(value + "T00:00:00Z").ok, "Enter a real calendar date.");

const reportMoment = z.union([
  calendarDate,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/)
    .refine((value) => calendarDate.safeParse(value.slice(0, 10)).success),
]);

const reportFields = z
  .object({
    courseId: z.guid().optional(),
    classSessionId: z.guid().optional(),
    studentId: z.guid().optional(),
    q: StudentFilters.shape.q,
    from: reportMoment.optional(),
    to: reportMoment.optional(),
    department: z.enum(ALLOWED_DEPARTMENTS).optional(),
    semester: StudentFilters.shape.semester,
    section: StudentFilters.shape.section,
    graduationYear: StudentFilters.shape.graduationYear,
    state: z.enum(["recorded", "all"]).default("recorded"),
  })
  .strict();

function validRanges(value: z.infer<typeof reportFields>) {
  return !value.from || !value.to || value.from <= value.to;
}

export const ReportFilters = reportFields.refine(validRanges, "Check the date ranges.");
export type ReportFilters = z.infer<typeof ReportFilters>;
export const ReportQuery = reportFields
  .extend({ cursor: z.string().min(1).max(512).optional() })
  .refine(validRanges, "Check the date ranges.");
export type ReportQuery = z.infer<typeof ReportQuery>;

export function parseReportQuery(params: URLSearchParams) {
  return ReportQuery.safeParse(nonemptyParams(params, Object.keys(reportFields.shape)));
}

export const REPORT_SOURCES = {
  usn_entry: "Typed USN",
  student_id_ocr: "Card OCR",
  student_id_barcode: "Card barcode",
} as const;

export interface ReportRow {
  id: string;
  classSessionId: string;
  classTitle: string;
  courseCode: string | null;
  studentId: string;
  studentName: string;
  usn: string | null;
  department: string | null;
  semester: number | null;
  section: string | null;
  graduationYear: number | null;
  checkedInAt: string;
  studentStatusAtCheckin: "enrolled" | "inactive";
  inputMethod: keyof typeof REPORT_SOURCES;
  state: "recorded" | "voided";
  classAttendance: number;
  studentAttendance: number;
  editToken: string;
}

export interface AttendanceReport {
  items: ReportRow[];
  nextCursor: string | null;
  previousCursor: string | null;
  totals: { checkIns: number; uniqueStudents: number; classes: number };
}
