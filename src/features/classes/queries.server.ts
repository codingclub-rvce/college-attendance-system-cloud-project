import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/server/db";
import type { FacultyMutationTx } from "@/lib/server/faculty-auth";
import type { ClassState } from "./contracts";

export interface ClassSessionRow {
  id: string;
  courseId: string | null;
  title: string;
  courseCode: string | null;
  room: string | null;
  startsAt: Date;
  endsAt: Date;
  attendanceOpensAt: Date;
  attendanceClosesAt: Date;
  state: ClassState;
  createdByFacultyId: string;
  presentCount?: number;
  enrolledCount?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ScannerAccessRow {
  classSessionId: string;
  credentialVersion: string;
  changedByFacultyId: string;
  changedAt: Date;
}

interface RawDbClassRow extends Record<string, unknown> {
  id: string;
  course_id: string | null;
  title: string;
  course_code: string | null;
  room: string | null;
  starts_at: Date | string;
  ends_at: Date | string;
  attendance_opens_at: Date | string;
  attendance_closes_at: Date | string;
  state: string;
  created_by_faculty_id: string;
  present_count?: number | string | null;
  enrolled_count?: number | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapDbRowToClass(row: RawDbClassRow): ClassSessionRow {
  return {
    id: row.id,
    courseId: row.course_id,
    title: row.title,
    courseCode: row.course_code,
    room: row.room,
    startsAt: row.starts_at instanceof Date ? row.starts_at : new Date(row.starts_at),
    endsAt: row.ends_at instanceof Date ? row.ends_at : new Date(row.ends_at),
    attendanceOpensAt:
      row.attendance_opens_at instanceof Date
        ? row.attendance_opens_at
        : new Date(row.attendance_opens_at),
    attendanceClosesAt:
      row.attendance_closes_at instanceof Date
        ? row.attendance_closes_at
        : new Date(row.attendance_closes_at),
    state: row.state as ClassState,
    createdByFacultyId: row.created_by_faculty_id,
    ...(row.present_count !== undefined && row.present_count !== null
      ? { presentCount: Number(row.present_count) }
      : {}),
    ...(row.enrolled_count !== undefined
      ? { enrolledCount: row.enrolled_count === null ? null : Number(row.enrolled_count) }
      : {}),
    createdAt: row.created_at instanceof Date ? row.created_at : new Date(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at : new Date(row.updated_at),
  };
}

export async function lockClassRow(
  tx: FacultyMutationTx,
  classId: string,
  mode: "update" | "share" = "update",
): Promise<ClassSessionRow | null> {
  const result = await tx.execute<RawDbClassRow>(sql`
    SELECT id, course_id, title, course_code, room, starts_at, ends_at,
      attendance_opens_at, attendance_closes_at, state, created_by_faculty_id, created_at, updated_at
    FROM class_sessions
    WHERE id = ${classId}::uuid
    ${mode === "share" ? sql`FOR SHARE` : sql`FOR UPDATE`}
  `);
  const row = result[0];
  return row ? mapDbRowToClass(row) : null;
}

export async function lockClassScannerAccess(
  tx: FacultyMutationTx,
  classId: string,
  mode: "update" | "share" = "update",
): Promise<ScannerAccessRow | null> {
  const result = await tx.execute<
    {
      class_session_id: string;
      credential_version: string;
      changed_by_faculty_id: string;
      changed_at: Date | string;
    } & Record<string, unknown>
  >(sql`
    SELECT class_session_id, credential_version::text, changed_by_faculty_id, changed_at
    FROM class_scanner_access
    WHERE class_session_id = ${classId}::uuid
    ${mode === "share" ? sql`FOR SHARE` : sql`FOR UPDATE`}
  `);
  const row = result[0];
  if (!row) return null;
  return {
    classSessionId: row.class_session_id,
    credentialVersion: row.credential_version,
    changedByFacultyId: row.changed_by_faculty_id,
    changedAt: row.changed_at instanceof Date ? row.changed_at : new Date(row.changed_at),
  };
}

export async function insertClassRow(
  tx: FacultyMutationTx,
  data: {
    courseId?: string | null;
    title: string;
    courseCode?: string | null;
    room?: string | null;
    startsAt: Date;
    endsAt: Date;
    attendanceOpensAt: Date;
    attendanceClosesAt: Date;
    createdByFacultyId: string;
  },
): Promise<ClassSessionRow> {
  const result = await tx.execute<RawDbClassRow>(sql`
    INSERT INTO class_sessions (
      course_id, title, course_code, room, starts_at, ends_at,
      attendance_opens_at, attendance_closes_at, state, created_by_faculty_id, created_at, updated_at
    ) VALUES (
      ${data.courseId ?? null}::uuid,
      ${data.title},
      ${data.courseCode ?? null},
      ${data.room ?? null},
      ${data.startsAt.toISOString()},
      ${data.endsAt.toISOString()},
      ${data.attendanceOpensAt.toISOString()},
      ${data.attendanceClosesAt.toISOString()},
      'scheduled',
      ${data.createdByFacultyId}::uuid,
      clock_timestamp(),
      clock_timestamp()
    )
    RETURNING id, course_id, title, course_code, room, starts_at, ends_at,
      attendance_opens_at, attendance_closes_at, state, created_by_faculty_id, created_at, updated_at
  `);
  return mapDbRowToClass(result[0]!);
}

export async function updateClassRow(
  tx: FacultyMutationTx,
  classId: string,
  data: {
    title: string;
    courseCode: string | null;
    room: string | null;
    startsAt: Date;
    endsAt: Date;
    attendanceOpensAt: Date;
    attendanceClosesAt: Date;
    state: ClassState;
  },
): Promise<ClassSessionRow> {
  const result = await tx.execute<RawDbClassRow>(sql`
    UPDATE class_sessions
    SET title = ${data.title},
        course_code = ${data.courseCode},
        room = ${data.room},
        starts_at = ${data.startsAt.toISOString()},
        ends_at = ${data.endsAt.toISOString()},
        attendance_opens_at = ${data.attendanceOpensAt.toISOString()},
        attendance_closes_at = ${data.attendanceClosesAt.toISOString()},
        state = ${data.state},
        updated_at = clock_timestamp()
    WHERE id = ${classId}::uuid
    RETURNING id, course_id, title, course_code, room, starts_at, ends_at,
      attendance_opens_at, attendance_closes_at, state, created_by_faculty_id, created_at, updated_at
  `);
  return mapDbRowToClass(result[0]!);
}

export async function archiveClassRow(
  tx: FacultyMutationTx,
  classId: string,
): Promise<ClassSessionRow> {
  const result = await tx.execute<RawDbClassRow>(sql`
    UPDATE class_sessions
    SET state = 'archived', updated_at = clock_timestamp()
    WHERE id = ${classId}::uuid
    RETURNING id, course_id, title, course_code, room, starts_at, ends_at,
      attendance_opens_at, attendance_closes_at, state, created_by_faculty_id, created_at, updated_at
  `);
  return mapDbRowToClass(result[0]!);
}

export async function rotateScannerAccessVersion(
  tx: FacultyMutationTx,
  classId: string,
  changedByFacultyId: string,
): Promise<string> {
  const result = await tx.execute<{ credential_version: string } & Record<string, unknown>>(sql`
    UPDATE class_scanner_access
    SET credential_version = credential_version + 1,
        changed_by_faculty_id = ${changedByFacultyId}::uuid,
        changed_at = clock_timestamp()
    WHERE class_session_id = ${classId}::uuid
    RETURNING credential_version::text
  `);
  return result[0]?.credential_version ?? "1";
}

export async function getClassById(classId: string): Promise<ClassSessionRow | null> {
  const result = await db.execute<RawDbClassRow>(sql`
    SELECT cs.id, cs.course_id, cs.title, cs.course_code, cs.room, cs.starts_at, cs.ends_at,
      cs.attendance_opens_at, cs.attendance_closes_at, cs.state, cs.created_by_faculty_id,
      cs.created_at, cs.updated_at,
      (SELECT count(*)::integer FROM attendance a WHERE a.class_session_id = cs.id AND a.state = 'recorded') AS present_count,
      CASE WHEN cs.course_id IS NULL THEN NULL
        ELSE (SELECT count(*)::integer FROM course_enrollments ce WHERE ce.course_id = cs.course_id)
      END AS enrolled_count
    FROM class_sessions cs
    WHERE cs.id = ${classId}::uuid
  `);
  const row = result[0];
  return row ? mapDbRowToClass(row) : null;
}

export async function listClassesInRangeQuery(params: {
  from: Date;
  to: Date;
  courseId?: string;
}): Promise<ClassSessionRow[]> {
  const courseClause = params.courseId ? sql`AND cs.course_id = ${params.courseId}::uuid` : sql``;
  const result = await db.execute<RawDbClassRow>(sql`
    SELECT cs.id, cs.course_id, cs.title, cs.course_code, cs.room, cs.starts_at, cs.ends_at,
      cs.attendance_opens_at, cs.attendance_closes_at, cs.state, cs.created_by_faculty_id,
      cs.created_at, cs.updated_at,
      (SELECT count(*)::integer FROM attendance a WHERE a.class_session_id = cs.id AND a.state = 'recorded') AS present_count,
      CASE WHEN cs.course_id IS NULL THEN NULL
        ELSE (SELECT count(*)::integer FROM course_enrollments ce WHERE ce.course_id = cs.course_id)
      END AS enrolled_count
    FROM class_sessions cs
    WHERE cs.state IN ('scheduled', 'open', 'closed')
      AND cs.starts_at >= ${params.from.toISOString()}::timestamptz
      AND cs.starts_at < ${params.to.toISOString()}::timestamptz
      ${courseClause}
    ORDER BY cs.starts_at ASC, cs.id ASC
    LIMIT 200
  `);
  return result.map(mapDbRowToClass);
}

export async function listClassesQuery(params: {
  state?: ClassState;
  courseId?: string;
  limit: number;
  cursor?: { startsAt: Date; id: string };
}): Promise<ClassSessionRow[]> {
  const stateClause = params.state
    ? sql`cs.state = ${params.state}`
    : sql`cs.state IN ('scheduled', 'open', 'closed')`;
  const courseClause = params.courseId ? sql`AND cs.course_id = ${params.courseId}::uuid` : sql``;
  const cursorClause = params.cursor
    ? sql`AND (
        cs.starts_at < ${params.cursor.startsAt.toISOString()}
        OR (cs.starts_at = ${params.cursor.startsAt.toISOString()} AND cs.id < ${params.cursor.id}::uuid)
      )`
    : sql``;

  const result = await db.execute<RawDbClassRow>(sql`
    SELECT cs.id, cs.course_id, cs.title, cs.course_code, cs.room, cs.starts_at, cs.ends_at,
      cs.attendance_opens_at, cs.attendance_closes_at, cs.state, cs.created_by_faculty_id,
      cs.created_at, cs.updated_at,
      (SELECT count(*)::integer FROM attendance a WHERE a.class_session_id = cs.id AND a.state = 'recorded') AS present_count,
      CASE WHEN cs.course_id IS NULL THEN NULL
        ELSE (SELECT count(*)::integer FROM course_enrollments ce WHERE ce.course_id = cs.course_id)
      END AS enrolled_count
    FROM class_sessions cs
    WHERE ${stateClause} ${courseClause} ${cursorClause}
    ORDER BY cs.starts_at DESC, cs.id DESC
    LIMIT ${params.limit + 1}
  `);
  return result.map(mapDbRowToClass);
}
