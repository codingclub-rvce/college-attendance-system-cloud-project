import { z } from "zod";
import { ALLOWED_DEPARTMENTS } from "@/lib/college-fields";

const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid YYYY-MM-DD date.")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number);
    const probe = new Date(Date.UTC(y!, m! - 1, d!));
    return (
      probe.getUTCFullYear() === y && probe.getUTCMonth() === m! - 1 && probe.getUTCDate() === d
    );
  }, "Enter a real calendar date.");

const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM 24-hour format.");

function optionalText(max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" && !v.trim() ? null : v),
    z
      .string()
      .trim()
      .min(1)
      .max(max)
      .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), "Control characters are not allowed.")
      .nullable()
      .default(null),
  );
}

const daysArray = z
  .array(z.number().int().min(0).max(6))
  .min(1, "Select at least one weekday.")
  .max(7)
  .transform((vals) => [...new Set(vals)]);

export const CreateCourseInput = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, "Enter a course code.")
      .max(32)
      .transform((v) => v.toUpperCase()),
    title: z.string().trim().min(1, "Enter a course title.").max(160),
    department: z.preprocess(
      (v) => (typeof v === "string" && !v.trim() ? null : v),
      z.enum(ALLOWED_DEPARTMENTS).nullable().default(null),
    ),
    semester: z.preprocess(
      (v) => (v === "" || v === undefined ? null : v === null ? null : Number(v)),
      z.number().int().min(1).max(8).nullable().default(null),
    ),
    section: optionalText(10).transform((v) => (v ? v.toUpperCase() : null)),
    room: optionalText(64),
    daysOfWeek: daysArray,
    startTime: timeString,
    endTime: timeString,
    termStartDate: calendarDate,
    termEndDate: calendarDate,
    autoEnrollMatching: z.boolean().default(true),
  })
  .strict()
  .refine((d) => d.endTime > d.startTime, {
    message: "End time must be later than start time.",
    path: ["endTime"],
  })
  .refine((d) => d.termEndDate >= d.termStartDate, {
    message: "Term end date must not be before term start date.",
    path: ["termEndDate"],
  });

export const UpdateCourseInput = z
  .object({
    code: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .transform((v) => v.toUpperCase())
      .optional(),
    title: z.string().trim().min(1).max(160).optional(),
    department: z
      .preprocess(
        (v) => (typeof v === "string" && !v.trim() ? null : v),
        z.enum(ALLOWED_DEPARTMENTS).nullable(),
      )
      .optional(),
    semester: z
      .preprocess(
        (v) => (v === "" ? null : v === null ? null : Number(v)),
        z.number().int().min(1).max(8).nullable(),
      )
      .optional(),
    section: optionalText(10)
      .transform((v) => (v ? v.toUpperCase() : null))
      .optional(),
    room: optionalText(64).optional(),
    daysOfWeek: daysArray.optional(),
    startTime: timeString.optional(),
    endTime: timeString.optional(),
    termStartDate: calendarDate.optional(),
    termEndDate: calendarDate.optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, "Provide at least one course field to update.");

export const EnrollStudentsInput = z
  .object({
    action: z.enum(["add", "remove", "enroll-matching"]),
    studentIds: z.array(z.string().uuid()).max(500).optional(),
    department: z.enum(ALLOWED_DEPARTMENTS).nullable().optional(),
    semester: z.number().int().min(1).max(8).nullable().optional(),
    section: optionalText(10)
      .transform((v) => (v ? v.toUpperCase() : null))
      .optional(),
  })
  .strict();

export interface CourseObject {
  id: string;
  code: string;
  title: string;
  department: string | null;
  semester: number | null;
  section: string | null;
  room: string | null;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  termStartDate: string;
  termEndDate: string;
  facultyAccountId: string;
  facultyName: string;
  archivedAt: string | null;
  enrolledCount: number;
  upcomingSessionsCount: number;
  totalSessionsCount: number;
  createdAt: string;
  updatedAt: string;
}
