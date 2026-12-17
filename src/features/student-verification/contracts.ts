import { z } from "zod";
import { hasControlCharacters } from "./normalization";

export type IdentifierType = "usn" | "student_id";
export type StudentStatus = "enrolled" | "inactive";

export interface StudentIdentifier {
  type: IdentifierType;
  value: string;
}

export interface StudentCourseSchedule {
  id: string;
  code: string;
  title: string;
  room: string | null;
  daysOfWeek: number[];
  startTime: string;
  endTime: string;
  facultyName: string;
}

export interface StudentUpcomingClass {
  id: string;
  title: string;
  courseCode: string | null;
  room: string | null;
  startsAt: string;
  endsAt: string;
  state: "scheduled" | "open";
}

export type StudentVerificationData =
  | {
      isEnrolled: true;
      studentStatus: StudentStatus;
      department: string | null;
      semester: number | null;
      section: string | null;
      courses: StudentCourseSchedule[];
      upcomingClasses: StudentUpcomingClass[];
    }
  | {
      isEnrolled: false;
      studentStatus: null;
      department: null;
      semester: null;
      section: null;
      courses: [];
      upcomingClasses: [];
    };

export const StudentVerificationRequestSchema = z.strictObject(
  {
    identifier: z.strictObject(
      {
        type: z.enum(["usn", "student_id"], {
          error: "Identifier type must be either 'usn' or 'student_id'.",
        }),
        value: z
          .string({
            error: (issue) =>
              issue.input === undefined
                ? "Identifier value is required."
                : "Identifier value must be a string.",
          })
          .refine((v) => !hasControlCharacters(v), {
            message: "Identifier value contains invalid control characters.",
            params: { code: "INVALID_CHARACTERS" },
          })
          .refine((v) => v.trim().length >= 1, {
            message: "Identifier value cannot be empty.",
            params: { code: "TOO_SHORT" },
          })
          .refine((v) => v.trim().length <= 64, {
            message: "Identifier value exceeds maximum allowed length of 64 characters.",
            params: { code: "TOO_LONG" },
          }),
      },
      { error: "Unrecognized fields in identifier object." },
    ),
  },
  { error: "Unrecognized top-level fields in request body." },
);

const CourseScheduleSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  room: z.string().nullable(),
  daysOfWeek: z.array(z.number().int()),
  startTime: z.string(),
  endTime: z.string(),
  facultyName: z.string(),
});

const UpcomingClassSchema = z.object({
  id: z.string(),
  title: z.string(),
  courseCode: z.string().nullable(),
  room: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  state: z.enum(["scheduled", "open"]),
});

export const StudentVerificationDataSchema = z.discriminatedUnion("isEnrolled", [
  z.object({
    isEnrolled: z.literal(true),
    studentStatus: z.enum(["enrolled", "inactive"]),
    department: z.string().nullable(),
    semester: z.number().int().nullable(),
    section: z.string().nullable(),
    courses: z.array(CourseScheduleSchema),
    upcomingClasses: z.array(UpcomingClassSchema),
  }),
  z.object({
    isEnrolled: z.literal(false),
    studentStatus: z.null(),
    department: z.null(),
    semester: z.null(),
    section: z.null(),
    courses: z.tuple([]),
    upcomingClasses: z.tuple([]),
  }),
]);
