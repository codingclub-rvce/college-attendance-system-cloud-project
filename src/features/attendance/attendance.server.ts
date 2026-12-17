import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/server/db";
import { secretDigest as digest } from "@/lib/server/faculty-auth-crypto";
import { consumeRequestBudget } from "@/lib/server/request-budget";
import type { AttendanceInput, AttendanceResult, StudentStatus } from "./contracts";

interface StudentRow {
  id: string;
  full_name: string;
  usn: string | null;
  student_id: string;
  department: string | null;
  semester: number | null;
  section: string | null;
  status: string;
}

export type ScannerAuthContext =
  | { kind: "scanner"; token: string }
  | { kind: "faculty"; token: string };

function issueReview(
  classId: string,
  secretToken: string,
  identifier: AttendanceInput["identifier"],
  student: StudentRow,
  method: string,
) {
  return createHmac("sha256", secretToken)
    .update(
      JSON.stringify([
        classId,
        identifier.type,
        identifier.value,
        method,
        student.id,
        student.full_name,
        student.student_id,
        student.status,
      ]),
    )
    .digest("base64url");
}

export async function handleAttendance(
  classId: string,
  auth: ScannerAuthContext,
  input: AttendanceInput,
): Promise<AttendanceResult> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(auth.token)) return { status: "session-expired" };

  return db.transaction(async (tx) => {
    let scannerSessionId: string;
    let courseId: string | null;

    if (auth.kind === "faculty") {
      const sessions = await tx.execute<{
        faculty_account_id: string;
        full_name: string;
        authorization_version: string;
        current_version: string;
        enabled: boolean;
      }>(sql`
        SELECT s.faculty_account_id, f.full_name, s.authorization_version::text,
          f.authorization_version::text AS current_version, f.enabled
        FROM faculty_sessions s
        JOIN faculty_accounts f ON f.id = s.faculty_account_id
        WHERE s.token_hash = ${digest(auth.token)} AND s.expires_at > clock_timestamp()
        FOR SHARE OF f, s
      `);
      const fac = sessions[0];
      if (!fac || !fac.enabled || fac.authorization_version !== fac.current_version) {
        return { status: "session-expired" };
      }

      const classRows = await tx.execute<{
        id: string;
        state: string;
        course_id: string | null;
      }>(sql`
        SELECT id, state, course_id FROM class_sessions WHERE id = ${classId}::uuid FOR SHARE
      `);
      const cls = classRows[0];
      if (!cls || cls.state !== "open") return { status: "class-closed" };
      courseId = cls.course_id;

      const ensured = await tx.execute<{ id: string }>(sql`
        INSERT INTO scanner_sessions (
          class_session_id, operator_label, faculty_account_id, credential_version, expires_at
        )
        VALUES (
          ${classId}::uuid, ${fac.full_name}, ${fac.faculty_account_id}::uuid, 0, clock_timestamp() + interval '30 days'
        )
        ON CONFLICT (class_session_id, faculty_account_id)
        WHERE faculty_account_id IS NOT NULL AND revoked_at IS NULL
        DO UPDATE SET
          operator_label = EXCLUDED.operator_label,
          expires_at = GREATEST(scanner_sessions.expires_at, clock_timestamp() + interval '30 days')
        RETURNING id
      `);
      scannerSessionId = ensured[0]!.id;
    } else {
      const [session] = await tx.execute<{
        id: string;
        class_state: string | null;
        course_id: string | null;
        expires_at: string | Date | null;
        credential_current: boolean | null;
      }>(sql`
        WITH candidate AS MATERIALIZED (
          SELECT id, class_session_id FROM scanner_sessions
          WHERE class_session_id = ${classId}::uuid
            AND token_digest = decode(${digest(auth.token)}, 'hex')
        ), locked_class AS MATERIALIZED (
          SELECT cs.id, cs.state, cs.course_id
          FROM candidate c JOIN class_sessions cs ON cs.id = c.class_session_id FOR SHARE OF cs
        ), locked_access AS MATERIALIZED (
          SELECT a.class_session_id, a.credential_version
          FROM locked_class cs JOIN class_scanner_access a ON a.class_session_id = cs.id
          WHERE cs.state = 'open' FOR SHARE OF a
        ), locked_session AS MATERIALIZED (
          SELECT s.id, s.expires_at,
            s.revoked_at IS NULL AND s.credential_version = a.credential_version AS credential_current
          FROM locked_access a
          JOIN scanner_sessions s ON s.class_session_id = a.class_session_id
          JOIN candidate c ON c.id = s.id FOR SHARE OF s
        )
        SELECT c.id, cs.state AS class_state, cs.course_id, s.expires_at, s.credential_current
        FROM candidate c
        LEFT JOIN locked_class cs ON cs.id = c.class_session_id
        LEFT JOIN locked_session s ON s.id = c.id
      `);
      if (!session) return { status: "session-expired" };
      if (session.class_state !== "open") return { status: "class-closed" };
      if (!session.credential_current || !session.expires_at) {
        return { status: "session-expired" };
      }
      const [timeCheck] = await tx.execute<{ current: boolean }>(sql`
        SELECT clock_timestamp() < ${new Date(session.expires_at).toISOString()}::timestamptz AS current
      `);
      if (!timeCheck?.current) return { status: "session-expired" };

      scannerSessionId = session.id;
      courseId = session.course_id;
    }

    const budget = await consumeRequestBudget(
      tx,
      digest(`attendance:${scannerSessionId}`),
      300,
      60,
    );
    if (!budget.allowed) {
      return { status: "limited", retryAfterSeconds: budget.retryAfterSeconds };
    }

    const column = input.identifier.type === "usn" ? sql`usn` : sql`student_id`;
    const rows = await tx.execute<StudentRow & Record<string, unknown>>(sql`
      SELECT id, full_name, usn, student_id, department, semester, section, status
      FROM students
      WHERE ${column} = ${input.identifier.value} AND archived_at IS NULL FOR SHARE
    `);
    const student = rows[0];
    if (!student) return { status: "not-found" };
    if (student.status !== "enrolled" && student.status !== "inactive") {
      return { status: "ineligible" };
    }
    const studentStatus: StudentStatus = student.status;

    let enrolledInCourse: boolean | null = null;
    if (courseId) {
      const enrolledRows = await tx.execute<{ ok: boolean }>(sql`
        SELECT EXISTS (
          SELECT 1 FROM course_enrollments
          WHERE course_id = ${courseId}::uuid AND student_id = ${student.id}::uuid
        ) AS ok
      `);
      enrolledInCourse = Boolean(enrolledRows[0]?.ok);
    }

    const method =
      input.identifier.type === "usn"
        ? "usn_entry"
        : input.identifier.source === "barcode"
          ? "student_id_barcode"
          : "student_id_ocr";
    const reviewToken = issueReview(classId, auth.token, input.identifier, student, method);

    if (input.action === "review") {
      return {
        status: "review",
        name: student.full_name,
        usn: student.usn,
        studentId: student.student_id,
        department: student.department,
        semester: student.semester === null ? null : Number(student.semester),
        section: student.section,
        studentStatus,
        enrolledInCourse,
        reviewToken,
      };
    }

    const supplied = Buffer.from(input.reviewToken);
    const expected = Buffer.from(reviewToken);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return { status: "review-changed" };
    }

    const inserted = await tx.execute<{ id: string }>(sql`
      INSERT INTO attendance (
        class_session_id, student_id, scanner_session_id, checked_in_at, input_method, student_status_at_checkin
      )
      VALUES (
        ${classId}::uuid, ${student.id}::uuid, ${scannerSessionId}::uuid,
        clock_timestamp(), ${method}, ${studentStatus}
      )
      ON CONFLICT (class_session_id, student_id) DO NOTHING
      RETURNING id
    `);
    if (inserted[0]) return { status: "recorded", studentStatus };

    const existing = await tx.execute<{
      state: "recorded" | "voided";
      student_status_at_checkin: StudentStatus;
    }>(sql`
      SELECT state, student_status_at_checkin FROM attendance
      WHERE class_session_id = ${classId}::uuid AND student_id = ${student.id}::uuid FOR SHARE
    `);
    const row = existing[0];
    if (!row) throw new Error("Could not determine the check-in result.");
    return {
      status: row.state === "voided" ? "voided" : "already-recorded",
      studentStatus: row.student_status_at_checkin,
    };
  });
}
