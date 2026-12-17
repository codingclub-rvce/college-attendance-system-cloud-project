import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { insertAuditEvent, insertAuditEvents } from "@/lib/server/audit";
import {
  requireFacultyRead,
  withFacultyMutation,
  type FacultyMutationTx,
} from "@/lib/server/faculty-auth";
import { secretDigest } from "@/lib/server/faculty-auth-crypto";
import { FacultyOperationError, isUniqueViolation } from "@/lib/server/faculty-route";
import {
  CreateStudentInput,
  DeleteStudentInput,
  STUDENT_FIELDS,
  STUDENT_LABELS,
  StudentInput,
  StudentLookup,
  textField,
  type StudentFilters,
  type StudentQuery,
  type StudentRecord,
} from "./contracts";

export interface StudentRow extends Record<string, unknown> {
  id: string;
  full_name: string;
  usn: string | null;
  student_id: string;
  department: StudentInput["department"];
  semester: number | null;
  section: string | null;
  graduation_year: number | null;
  email: string | null;
  phone: string | null;
  status: "enrolled" | "inactive";
  version: string;
  archived_at: string | null;
  sort_name?: string;
}

export const studentColumns = sql`id, full_name, usn, student_id, department, semester, section,
  graduation_year, email, phone, status, updated_at::text AS version,
  to_char(archived_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS archived_at`;

export function projectStudent(row: StudentRow): StudentRecord {
  const value = {
    id: row.id,
    fullName: row.full_name,
    usn: row.usn,
    studentId: row.student_id,
    department: row.department,
    semester: row.semester === null ? null : Number(row.semester),
    section: row.section,
    graduationYear: row.graduation_year === null ? null : Number(row.graduation_year),
    email: row.email,
    phone: row.phone,
    status: row.status,
    archivedAt: row.archived_at,
  };
  return { ...value, editToken: secretDigest(JSON.stringify([value, row.version])) };
}

export async function insertStudent(
  tx: FacultyMutationTx,
  input: StudentInput,
  facultyId: string,
): Promise<StudentRecord | null> {
  const [student] = await insertStudents(tx, [input], facultyId);
  return student ?? null;
}

export async function insertStudents(
  tx: FacultyMutationTx,
  inputs: StudentInput[],
  facultyId: string,
  skipConflict = false,
): Promise<StudentRecord[]> {
  if (inputs.length === 0) return [];
  const rows = await tx.execute<StudentRow>(sql`
    INSERT INTO students (
      full_name, usn, student_id, department, semester, section,
      graduation_year, email, phone, status, created_by_faculty_id
    )
    VALUES ${sql.join(
      inputs.map(
        (input) => sql`(
        ${input.fullName}, ${input.usn}, ${input.studentId}, ${input.department},
        ${input.semester}, ${input.section}, ${input.graduationYear},
        ${input.email}, ${input.phone}, ${input.status}, ${facultyId}::uuid
      )`,
      ),
      sql`, `,
    )}
    ${skipConflict ? sql`ON CONFLICT DO NOTHING` : sql``}
    RETURNING ${studentColumns}
  `);
  const inputByStudentId = new Map(inputs.map((input) => [input.studentId, input]));
  await insertAuditEvents(
    tx,
    rows.map((row) => ({
      action: "student.created",
      actorFacultyId: facultyId,
      subjectType: "student",
      subjectId: row.id,
      changes: { after: inputByStudentId.get(row.student_id) },
    })),
  );
  return rows.map(projectStudent);
}

function invalidFields(error: z.ZodError) {
  return new FacultyOperationError(
    "INVALID_REQUEST",
    400,
    "Check the student fields.",
    error.issues.map((issue) => ({
      path: issue.path.join("."),
      code: "INVALID_FIELD",
      message: issue.message,
    })),
  );
}

function identifierConflict() {
  return new FacultyOperationError(
    "STUDENT_IDENTIFIER_CONFLICT",
    409,
    "A student already uses this USN or Student ID. Review the existing record before adding another.",
  );
}

export async function createStudent(token: string, input: CreateStudentInput) {
  try {
    return await withFacultyMutation(token, async (tx, actor) => {
      const parsed = CreateStudentInput.safeParse(input);
      if (!parsed.success) throw invalidFields(parsed.error);
      const student = await insertStudent(tx, parsed.data, actor.id);
      if (!student) throw new Error("Student creation was not confirmed.");
      return student;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw identifierConflict();
    throw error;
  }
}

export async function getStudent(token: string, id: string) {
  await requireFacultyRead(token);
  const rows = await db.execute<StudentRow>(
    sql`SELECT ${studentColumns} FROM students WHERE id = ${id}::uuid`,
  );
  if (!rows[0]) throw new FacultyOperationError("NOT_FOUND", 404, "Student not found.");
  return projectStudent(rows[0]);
}

export function studentFilters(query: StudentFilters) {
  const filters = [
    query.view === "archived" ? sql`archived_at IS NOT NULL` : sql`archived_at IS NULL`,
  ];
  if (query.q) {
    const pattern = "%" + query.q.replace(/[!%_]/g, "!$&") + "%";
    filters.push(sql`(lower(full_name) LIKE lower(${pattern}) ESCAPE '!' OR
      usn LIKE upper(${pattern}) ESCAPE '!' OR student_id LIKE upper(${pattern}) ESCAPE '!')`);
  }
  if (query.status) filters.push(sql`status = ${query.status}`);
  if (query.department) filters.push(sql`department = ${query.department}`);
  if (query.semester) filters.push(sql`semester = ${query.semester}`);
  if (query.section) filters.push(sql`upper(section) = ${query.section}`);
  if (query.graduationYear) filters.push(sql`graduation_year = ${query.graduationYear}`);
  return filters;
}

export async function listStudents(token: string, query: StudentQuery) {
  await requireFacultyRead(token);
  const filters = studentFilters(query);
  const scope = secretDigest(
    JSON.stringify([
      query.q,
      query.status ?? null,
      query.department ?? null,
      query.semester ?? null,
      query.section ?? null,
      query.graduationYear ?? null,
      query.view,
    ]),
  );
  if (query.cursor) {
    try {
      const after = z
        .object({ id: z.guid(), name: z.string().max(320), scope: z.literal(scope) })
        .strict()
        .parse(JSON.parse(Buffer.from(query.cursor, "base64url").toString("utf8")));
      filters.push(
        sql`(lower(full_name) COLLATE "C", id) > (${after.name}::text COLLATE "C", ${after.id}::uuid)`,
      );
    } catch {
      throw new FacultyOperationError(
        "INVALID_REQUEST",
        400,
        "The student page does not match these filters. Return to the first page.",
      );
    }
  }
  const rows = await db.execute<StudentRow>(sql`
    SELECT ${studentColumns}, lower(full_name) AS sort_name FROM students
    WHERE ${sql.join(filters, sql` AND `)}
    ORDER BY lower(full_name) COLLATE "C", id LIMIT 51
  `);
  const items = rows.slice(0, 50).map(projectStudent);
  const last = rows[49];
  return {
    items,
    nextCursor:
      rows.length > 50 && last
        ? Buffer.from(JSON.stringify({ id: last.id, name: last.sort_name, scope })).toString(
            "base64url",
          )
        : null,
  };
}

export async function lookupStudentIdentifiers(
  token: string,
  input: z.infer<typeof StudentLookup>,
) {
  await requireFacultyRead(token);
  const parsed = StudentLookup.safeParse(input);
  if (!parsed.success) throw invalidFields(parsed.error);
  const rows = await db.execute<StudentRow>(sql`
    SELECT ${studentColumns} FROM students
    WHERE usn = ${parsed.data.usn} OR student_id = ${parsed.data.studentId}
    ORDER BY id LIMIT 2
  `);
  return rows.map(projectStudent);
}

export async function updateStudent(
  token: string,
  id: string,
  input: StudentInput,
  editToken: string,
  reason: string,
) {
  try {
    return await withFacultyMutation(token, async (tx, actor) => {
      const parsed = StudentInput.safeParse(input);
      if (!parsed.success) throw invalidFields(parsed.error);
      input = parsed.data;
      const validatedReason = textField(500).safeParse(reason);
      if (!validatedReason.success) {
        throw new FacultyOperationError(
          "INVALID_REQUEST",
          400,
          "Enter a nonempty reason for the student edits.",
        );
      }
      reason = validatedReason.data;
      const current = await tx.execute<StudentRow>(
        sql`SELECT ${studentColumns} FROM students WHERE id = ${id}::uuid FOR UPDATE`,
      );
      if (!current[0]) throw new FacultyOperationError("NOT_FOUND", 404, "Student not found.");
      const before = projectStudent(current[0]);
      if (before.archivedAt) {
        throw new FacultyOperationError(
          "STUDENT_ARCHIVED",
          409,
          "Archived students cannot be edited.",
        );
      }
      if (before.editToken !== editToken) {
        throw new FacultyOperationError(
          "STUDENT_CHANGED",
          409,
          "This student changed. Reload before saving your edits.",
        );
      }
      if (STUDENT_FIELDS.every((key) => before[key] === input[key])) return before;
      const rows = await tx.execute<StudentRow>(sql`
        UPDATE students
        SET full_name = ${input.fullName},
            usn = ${input.usn},
            student_id = ${input.studentId},
            department = ${input.department},
            semester = ${input.semester},
            section = ${input.section},
            graduation_year = ${input.graduationYear},
            email = ${input.email},
            phone = ${input.phone},
            status = ${input.status},
            updated_at = clock_timestamp()
        WHERE id = ${id}::uuid
        RETURNING ${studentColumns}
      `);
      if (!rows[0]) throw new Error("Student update was not returned.");
      await insertAuditEvent(tx, {
        action: "student.updated",
        actorFacultyId: actor.id,
        subjectType: "student",
        subjectId: id,
        changes: {
          before: Object.fromEntries(STUDENT_FIELDS.map((key) => [key, before[key]])),
          after: input,
          reason,
        },
      });
      return projectStudent(rows[0]);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw identifierConflict();
    throw error;
  }
}

export async function studentHistory(token: string, studentId: string) {
  await requireFacultyRead(token);
  const rows = await db.execute<{
    id: string;
    at: string;
    action: string;
    actor_type: string;
    changes: Record<string, unknown>;
  }>(sql`
    SELECT id, to_char(occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,
      action, actor_type, changes
    FROM audit_events
    WHERE subject_type = 'student' AND subject_id = ${studentId}::uuid
    ORDER BY occurred_at DESC, id DESC LIMIT 21
  `);
  const object = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const display = (value: unknown) =>
    typeof value === "string" || typeof value === "number" ? String(value) : "Not recorded";
  return {
    hasMore: rows.length > 20,
    items: rows.slice(0, 20).map((row) => {
      const before = object(row.changes.before);
      const after = object(row.changes.after);
      return {
        id: row.id,
        at: row.at,
        action:
          row.action === "student.created"
            ? "Student added"
            : row.action === "student.archived"
              ? "Student archived"
              : row.action === "student.updated"
                ? "Student updated"
                : "Student record noted",
        actor: row.actor_type === "faculty" ? "Faculty" : "System",
        reason: typeof row.changes.reason === "string" ? row.changes.reason : null,
        fields: STUDENT_FIELDS.filter((key) => key in after && before[key] !== after[key]).map(
          (key) => ({
            label: STUDENT_LABELS[key],
            before: display(before[key]),
            after: display(after[key]),
          }),
        ),
      };
    }),
  };
}

export async function studentDeletionContext(token: string, studentId: string) {
  await requireFacultyRead(token);
  const rows = await db.execute<StudentRow & { attendance_count: number }>(sql`
    SELECT ${studentColumns},
      (SELECT count(*)::int FROM attendance WHERE student_id = students.id) AS attendance_count
    FROM students WHERE id = ${studentId}::uuid
  `);
  if (!rows[0]) throw new FacultyOperationError("NOT_FOUND", 404, "Student not found.");
  return { student: projectStudent(rows[0]), attendanceCount: Number(rows[0].attendance_count) };
}

export async function deleteStudent(
  token: string,
  studentId: string,
  input: z.infer<typeof DeleteStudentInput>,
) {
  return withFacultyMutation(token, async (tx, actor) => {
    const parsed = DeleteStudentInput.safeParse(input);
    if (!parsed.success) throw invalidFields(parsed.error);
    const value = parsed.data;
    const [row] = await tx.execute<StudentRow>(
      sql`SELECT ${studentColumns} FROM students WHERE id = ${studentId}::uuid FOR UPDATE`,
    );
    if (!row) throw new FacultyOperationError("NOT_FOUND", 404, "Student not found.");
    const student = projectStudent(row);
    if (value.studentName !== student.fullName) {
      throw new FacultyOperationError(
        "STUDENT_CHANGED",
        409,
        "The student name changed. Reload before deleting.",
      );
    }
    if (value.action === "archive" && student.archivedAt) return { status: "archived" as const };
    if (value.editToken !== student.editToken) {
      throw new FacultyOperationError(
        "STUDENT_CHANGED",
        409,
        "This student changed. Reload and review deletion again.",
      );
    }
    const [count] = await tx.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM attendance WHERE student_id = ${studentId}::uuid`,
    );
    const attendanceCount = Number(count!.n);
    if (value.action === "permanent" && attendanceCount !== value.attendanceCount) {
      throw new FacultyOperationError(
        "STUDENT_CHANGED",
        409,
        "Attendance changed. Reload and review the affected count before deleting.",
      );
    }
    if (value.action === "archive") {
      await tx.execute(
        sql`UPDATE students SET archived_at = clock_timestamp(), updated_at = clock_timestamp() WHERE id = ${studentId}::uuid`,
      );
      await insertAuditEvent(tx, {
        action: "student.archived",
        actorFacultyId: actor.id,
        subjectType: "student",
        subjectId: studentId,
        changes: {
          reason: "Faculty confirmed student archiving",
          attendanceRetained: attendanceCount,
        },
      });
      return { status: "archived" as const };
    }

    const [transaction] = await tx.execute<{ id: string }>(
      sql`SELECT pg_current_xact_id()::text AS id`,
    );
    await insertAuditEvent(tx, {
      action: "student.permanently_deleted",
      actorFacultyId: actor.id,
      subjectType: "student",
      subjectId: studentId,
      changes: {
        reason: "Faculty explicitly confirmed permanent student and attendance deletion",
        attendanceDeleted: attendanceCount,
        transactionId: transaction!.id,
      },
    });
    await tx.execute(sql`DELETE FROM attendance WHERE student_id = ${studentId}::uuid`);
    await tx.execute(sql`DELETE FROM students WHERE id = ${studentId}::uuid`);
    return { status: "deleted" as const, attendanceDeleted: attendanceCount };
  });
}
