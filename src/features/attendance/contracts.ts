import { z } from "zod";

const identifierValue = z
  .string()
  .max(128)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value))
  .transform((value) => value.trim().toUpperCase())
  .pipe(z.string().min(1).max(64));

const identifier = z.discriminatedUnion("type", [
  z.object({ type: z.literal("usn"), value: identifierValue }).strict(),
  z
    .object({
      type: z.literal("student_id"),
      value: identifierValue,
      source: z.enum(["ocr", "barcode"]).optional(),
    })
    .strict(),
]);

export const AttendanceInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("review"), identifier }).strict(),
  z
    .object({
      action: z.literal("record"),
      identifier,
      reviewToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    })
    .strict(),
]);

export type AttendanceInput = z.infer<typeof AttendanceInput>;
export type AttendeeIdentifier = z.infer<typeof identifier>;
export type StudentStatus = "enrolled" | "inactive";

export type AttendanceResult =
  | {
      status: "review";
      name: string;
      usn: string | null;
      studentId: string;
      department: string | null;
      semester: number | null;
      section: string | null;
      studentStatus: StudentStatus;
      enrolledInCourse: boolean | null;
      reviewToken: string;
    }
  | { status: "recorded" | "already-recorded" | "voided"; studentStatus: StudentStatus }
  | { status: "not-found" | "ineligible" | "review-changed" | "session-expired" | "class-closed" }
  | { status: "limited"; retryAfterSeconds: number };

export const AttendanceResultSchema = z.union([
  z
    .object({
      status: z.literal("review"),
      name: z.string().min(1),
      usn: z.string().nullable(),
      studentId: z.string().min(1).max(64),
      department: z.string().nullable(),
      semester: z.number().int().nullable(),
      section: z.string().nullable(),
      studentStatus: z.enum(["enrolled", "inactive"]),
      enrolledInCourse: z.boolean().nullable(),
      reviewToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    })
    .strict(),
  z
    .object({
      status: z.enum(["recorded", "already-recorded", "voided"]),
      studentStatus: z.enum(["enrolled", "inactive"]),
    })
    .strict(),
  z
    .object({
      status: z.enum([
        "not-found",
        "ineligible",
        "review-changed",
        "session-expired",
        "class-closed",
      ]),
    })
    .strict(),
  z.object({ status: z.literal("limited"), retryAfterSeconds: z.number().positive() }).strict(),
]);
