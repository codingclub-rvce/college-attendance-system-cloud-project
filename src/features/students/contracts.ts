import { z } from "zod";
import { ALLOWED_DEPARTMENTS } from "@/lib/college-fields";

export const textField = (max: number) =>
  z
    .string()
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "Control characters are not allowed.")
    .transform((value) => value.trim())
    .pipe(z.string().min(1, "Enter a value.").max(max, `Use at most ${max} characters.`));

const identifier = textField(128)
  .transform((value) => value.toUpperCase())
  .pipe(z.string().min(1).max(64));

export const yearField = z
  .number()
  .int("Enter a whole year.")
  .positive("Enter a year greater than zero.")
  .max(32767, "Use a year up to 32767.");

export const semesterField = z
  .number()
  .int("Semester must be a whole number.")
  .min(1, "Semester must be between 1 and 8.")
  .max(8, "Semester must be between 1 and 8.");

function optionalProfileField<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === "string" && !value.trim() ? null : value),
    schema.nullable().default(null),
  );
}

const sectionField = textField(10).transform((value) => value.toUpperCase());

export const StudentInput = z
  .object({
    fullName: textField(160),
    usn: optionalProfileField(identifier),
    studentId: identifier,
    department: optionalProfileField(
      z.enum(ALLOWED_DEPARTMENTS, { error: "Select a department." }),
    ),
    semester: optionalProfileField(semesterField),
    section: optionalProfileField(sectionField),
    graduationYear: optionalProfileField(yearField),
    email: optionalProfileField(z.string().trim().email("Enter a valid email address.").max(254)),
    phone: optionalProfileField(textField(40)),
    status: z.enum(["enrolled", "inactive"], {
      error: "Select enrolled or inactive.",
    }),
  })
  .strict();

export const CreateStudentInput = StudentInput;
export type CreateStudentInput = z.infer<typeof CreateStudentInput>;

export const UpdateStudentInput = StudentInput.extend({
  editToken: z.string().regex(/^[a-f0-9]{64}$/),
  reason: textField(500),
});

export type StudentInput = z.infer<typeof StudentInput>;
export const StudentRecordSchema = StudentInput.extend({
  id: z.guid(),
  editToken: z.string().regex(/^[a-f0-9]{64}$/),
  archivedAt: z.string().datetime().nullable(),
});
export type StudentRecord = z.infer<typeof StudentRecordSchema>;

export const STUDENT_LABELS = {
  fullName: "Full name",
  usn: "USN",
  studentId: "College Student ID",
  department: "Department",
  semester: "Semester",
  section: "Section",
  graduationYear: "Graduation year",
  email: "Email",
  phone: "Phone",
  status: "Enrollment status",
} satisfies Record<keyof StudentInput, string>;

export const STUDENT_FIELDS = Object.keys(STUDENT_LABELS) as (keyof StudentInput)[];

export const StudentFilters = z
  .object({
    q: z
      .string()
      .refine(
        (value) => !/[\u0000-\u001f\u007f]/.test(value),
        "Control characters are not allowed.",
      )
      .transform((value) => value.trim())
      .pipe(z.string().max(64))
      .default(""),
    status: z.enum(["enrolled", "inactive"]).optional(),
    department: z.enum(ALLOWED_DEPARTMENTS).optional(),
    semester: z.coerce.number().int().min(1).max(8).optional(),
    section: z
      .string()
      .trim()
      .max(10)
      .transform((v) => v.toUpperCase())
      .optional(),
    graduationYear: z.coerce.number().int().positive().max(32767).optional(),
    view: z.enum(["current", "archived"]).default("current"),
  })
  .strict();

export const StudentQuery = StudentFilters.extend({
  cursor: z.string().min(1).max(1024).optional(),
});
export type StudentFilters = z.infer<typeof StudentFilters>;
export type StudentQuery = z.infer<typeof StudentQuery>;

export const DeleteStudentInput = z
  .object({
    studentName: z.string().min(1).max(160),
    confirmation: z.literal("delete"),
    editToken: z.string().regex(/^[a-f0-9]{64}$/),
    action: z.enum(["archive", "permanent"]),
    attendanceCount: z.number().int().nonnegative(),
  })
  .strict();

export const StudentLookup = z
  .object({ usn: optionalProfileField(identifier), studentId: identifier })
  .strict();

export function nonemptyParams(
  params: URLSearchParams,
  blankFilters: readonly string[] = Object.keys(StudentFilters.shape),
) {
  if ([...params.keys()].some((key) => params.getAll(key).length > 1)) return null;
  return Object.fromEntries(
    [...params].filter(([key, value]) => value !== "" || !blankFilters.includes(key)),
  );
}
