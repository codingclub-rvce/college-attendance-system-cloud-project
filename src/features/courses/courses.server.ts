import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/server/db";
import { insertAuditEvent } from "@/lib/server/audit";
import { requireFacultyRead, withFacultyMutation } from "@/lib/server/faculty-auth";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import {
  CreateCourseInput,
  EnrollStudentsInput,
  UpdateCourseInput,
  type CourseObject,
} from "./contracts";
import { generateWeeklyOccurrences } from "./schedule";
import { projectClassSession, type ClassSessionObject } from "@/features/classes/contracts";

interface RawCourseRow extends Record<string, unknown> {
  id: string;
  code: string;
  title: string;
  department: string | null;
  semester: number | null;
  section: string | null;
  room: string | null;
  days_of_week: number[] | string;
  start_time: string;
  end_time: string;
  term_start_date: string;
  term_end_date: string;
  faculty_account_id: string;
  faculty_name: string;
  archived_at: Date | string | null;
  enrolled_count: number | string;
  upcoming_sessions_count: number | string;
  total_sessions_count: number | string;
  created_at: Date | string;
  updated_at: Date | string;
}

function parseDaysArray(raw: number[] | string): number[] {
  if (Array.isArray(raw)) return raw.map(Number);
  return raw.replace(/[{}]/g, "").split(",").filter(Boolean).map(Number);
}

function projectCourse(row: RawCourseRow): CourseObject {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    department: row.department,
    semester: row.semester === null ? null : Number(row.semester),
    section: row.section,
    room: row.room,
    daysOfWeek: parseDaysArray(row.days_of_week),
    startTime: row.start_time,
    endTime: row.end_time,
    termStartDate: row.term_start_date,
    termEndDate: row.term_end_date,
    facultyAccountId: row.faculty_account_id,
    facultyName: row.faculty_name,
    archivedAt: row.archived_at ? new Date(row.archived_at).toISOString() : null,
    enrolledCount: Number(row.enrolled_count ?? 0),
    upcomingSessionsCount: Number(row.upcoming_sessions_count ?? 0),
    totalSessionsCount: Number(row.total_sessions_count ?? 0),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

const courseSelectFields = sql`
  c.id, c.code, c.title, c.department, c.semester, c.section, c.room,
  c.days_of_week, c.start_time, c.end_time, c.term_start_date::text, c.term_end_date::text,
  c.faculty_account_id, f.full_name AS faculty_name, c.archived_at, c.created_at, c.updated_at,
  (SELECT count(*)::integer FROM course_enrollments ce WHERE ce.course_id = c.id) AS enrolled_count,
  (SELECT count(*)::integer FROM class_sessions cs WHERE cs.course_id = c.id AND cs.state IN ('scheduled', 'open') AND cs.ends_at >= clock_timestamp()) AS upcoming_sessions_count,
  (SELECT count(*)::integer FROM class_sessions cs WHERE cs.course_id = c.id AND cs.state <> 'archived') AS total_sessions_count
`;

export async function listCourses(token: string, includeArchived = false): Promise<CourseObject[]> {
  await requireFacultyRead(token);
  const rows = await db.execute<RawCourseRow>(sql`
    SELECT ${courseSelectFields}
    FROM courses c
    JOIN faculty_accounts f ON f.id = c.faculty_account_id
    ${includeArchived ? sql`` : sql`WHERE c.archived_at IS NULL`}
    ORDER BY c.archived_at NULLS FIRST, c.created_at DESC, c.id DESC
  `);
  return rows.map(projectCourse);
}

export async function createCourse(
  token: string,
  rawInput: unknown,
): Promise<{ course: CourseObject; generatedSessions: number; enrolledStudents: number }> {
  const parsed = CreateCourseInput.safeParse(rawInput);
  if (!parsed.success) {
    throw new FacultyOperationError(
      "INVALID_REQUEST",
      400,
      parsed.error.issues[0]?.message ?? "Check the course fields.",
    );
  }
  const input = parsed.data;
  const occurrences = generateWeeklyOccurrences({
    termStartDate: input.termStartDate,
    termEndDate: input.termEndDate,
    daysOfWeek: input.daysOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
  });

  return withFacultyMutation(token, async (tx, actor) => {
    const daysSql = sql`ARRAY[${sql.join(
      input.daysOfWeek.map((d) => sql`${d}::smallint`),
      sql`, `,
    )}]::smallint[]`;

    const inserted = await tx.execute<{ id: string }>(sql`
      INSERT INTO courses (
        code, title, department, semester, section, room,
        days_of_week, start_time, end_time, term_start_date, term_end_date, faculty_account_id
      ) VALUES (
        ${input.code}, ${input.title}, ${input.department}, ${input.semester}, ${input.section}, ${input.room},
        ${daysSql}, ${input.startTime}, ${input.endTime}, ${input.termStartDate}::date, ${input.termEndDate}::date, ${actor.id}::uuid
      )
      RETURNING id
    `);
    const courseId = inserted[0]!.id;

    let enrolledStudents = 0;
    if (input.autoEnrollMatching && (input.department || input.semester || input.section)) {
      const filters = [sql`archived_at IS NULL`, sql`status = 'enrolled'`];
      if (input.department) filters.push(sql`department = ${input.department}`);
      if (input.semester !== null) filters.push(sql`semester = ${input.semester}`);
      if (input.section) filters.push(sql`upper(section) = ${input.section}`);
      const enrolledRows = await tx.execute<{ student_id: string }>(sql`
        INSERT INTO course_enrollments (course_id, student_id)
        SELECT ${courseId}::uuid, id FROM students WHERE ${sql.join(filters, sql` AND `)}
        ON CONFLICT DO NOTHING
        RETURNING student_id
      `);
      enrolledStudents = enrolledRows.length;
    }

    let generatedSessions = 0;
    if (occurrences.length > 0) {
      const sessionTitle = `${input.code}: ${input.title}`;
      const createdSessions = await tx.execute<{ id: string }>(sql`
        INSERT INTO class_sessions (
          course_id, title, course_code, room, starts_at, ends_at,
          attendance_opens_at, attendance_closes_at, state, created_by_faculty_id
        ) VALUES ${sql.join(
          occurrences.map(
            (occ) => sql`(
            ${courseId}::uuid, ${sessionTitle}, ${input.code}, ${input.room},
            ${occ.startsAt.toISOString()}::timestamptz, ${occ.endsAt.toISOString()}::timestamptz,
            ${occ.attendanceOpensAt.toISOString()}::timestamptz, ${occ.attendanceClosesAt.toISOString()}::timestamptz,
            'scheduled', ${actor.id}::uuid
          )`,
          ),
          sql`, `,
        )}
        ON CONFLICT DO NOTHING
        RETURNING id
      `);
      generatedSessions = createdSessions.length;
    }

    await insertAuditEvent(tx, {
      action: "course.created",
      actorFacultyId: actor.id,
      subjectType: "course",
      subjectId: courseId,
      changes: {
        code: input.code,
        title: input.title,
        daysOfWeek: input.daysOfWeek,
        generatedSessions,
        enrolledStudents,
      },
    });

    const rows = await tx.execute<RawCourseRow>(sql`
      SELECT ${courseSelectFields}
      FROM courses c
      JOIN faculty_accounts f ON f.id = c.faculty_account_id
      WHERE c.id = ${courseId}::uuid
    `);
    return {
      course: projectCourse(rows[0]!),
      generatedSessions,
      enrolledStudents,
    };
  });
}

export async function getCourseDetail(token: string, courseId: string) {
  await requireFacultyRead(token);
  const rows = await db.execute<RawCourseRow>(sql`
    SELECT ${courseSelectFields}
    FROM courses c
    JOIN faculty_accounts f ON f.id = c.faculty_account_id
    WHERE c.id = ${courseId}::uuid
  `);
  if (!rows[0]) {
    throw new FacultyOperationError("COURSE_NOT_FOUND", 404, "Course not found.");
  }

  const enrolled = await db.execute<{
    id: string;
    full_name: string;
    usn: string | null;
    student_id: string;
    department: string | null;
    semester: number | null;
    section: string | null;
    status: string;
    enrolled_at: Date | string;
  }>(sql`
    SELECT st.id, st.full_name, st.usn, st.student_id, st.department, st.semester, st.section, st.status, ce.enrolled_at
    FROM course_enrollments ce
    JOIN students st ON st.id = ce.student_id
    WHERE ce.course_id = ${courseId}::uuid AND st.archived_at IS NULL
    ORDER BY lower(st.full_name) COLLATE "C", st.id
  `);

  const sessions = await db.execute<{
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
    present_count: number;
    created_at: Date | string;
    updated_at: Date | string;
  }>(sql`
    SELECT cs.id, cs.course_id, cs.title, cs.course_code, cs.room, cs.starts_at, cs.ends_at,
      cs.attendance_opens_at, cs.attendance_closes_at, cs.state, cs.created_at, cs.updated_at,
      (SELECT count(*)::integer FROM attendance a WHERE a.class_session_id = cs.id AND a.state = 'recorded') AS present_count
    FROM class_sessions cs
    WHERE cs.course_id = ${courseId}::uuid AND cs.state <> 'archived'
    ORDER BY cs.starts_at ASC, cs.id ASC
  `);

  return {
    course: projectCourse(rows[0]),
    enrolledStudents: enrolled.map((s) => ({
      id: s.id,
      fullName: s.full_name,
      usn: s.usn,
      studentId: s.student_id,
      department: s.department,
      semester: s.semester === null ? null : Number(s.semester),
      section: s.section,
      status: s.status,
      enrolledAt: new Date(s.enrolled_at).toISOString(),
    })),
    sessions: sessions.map(
      (s): ClassSessionObject =>
        projectClassSession({
          id: s.id,
          courseId: s.course_id,
          title: s.title,
          courseCode: s.course_code,
          room: s.room,
          startsAt: new Date(s.starts_at),
          endsAt: new Date(s.ends_at),
          attendanceOpensAt: new Date(s.attendance_opens_at),
          attendanceClosesAt: new Date(s.attendance_closes_at),
          state: s.state,
          presentCount: Number(s.present_count),
          createdAt: new Date(s.created_at),
          updatedAt: new Date(s.updated_at),
        }),
    ),
  };
}

export async function updateCourse(
  token: string,
  courseId: string,
  rawInput: unknown,
): Promise<CourseObject> {
  const parsed = UpdateCourseInput.safeParse(rawInput);
  if (!parsed.success) {
    throw new FacultyOperationError(
      "INVALID_REQUEST",
      400,
      parsed.error.issues[0]?.message ?? "Check the course fields.",
    );
  }
  const input = parsed.data;
  return withFacultyMutation(token, async (tx, actor) => {
    const existingRows = await tx.execute<RawCourseRow>(sql`
      SELECT ${courseSelectFields}
      FROM courses c
      JOIN faculty_accounts f ON f.id = c.faculty_account_id
      WHERE c.id = ${courseId}::uuid
      FOR UPDATE OF c
    `);
    const current = existingRows[0];
    if (!current) throw new FacultyOperationError("COURSE_NOT_FOUND", 404, "Course not found.");
    if (current.archived_at) {
      throw new FacultyOperationError(
        "INVALID_REQUEST",
        409,
        "Archived courses cannot be modified.",
      );
    }

    const nextCode = input.code ?? current.code;
    const nextTitle = input.title ?? current.title;
    const nextDept = input.department !== undefined ? input.department : current.department;
    const nextSem =
      input.semester !== undefined
        ? input.semester
        : current.semester === null
          ? null
          : Number(current.semester);
    const nextSec = input.section !== undefined ? input.section : current.section;
    const nextRoom = input.room !== undefined ? input.room : current.room;
    const nextDays = input.daysOfWeek ?? parseDaysArray(current.days_of_week);
    const nextStart = input.startTime ?? current.start_time;
    const nextEnd = input.endTime ?? current.end_time;
    const nextTermStart = input.termStartDate ?? current.term_start_date;
    const nextTermEnd = input.termEndDate ?? current.term_end_date;

    if (nextEnd <= nextStart) {
      throw new FacultyOperationError("INVALID_REQUEST", 400, "End time must follow start time.");
    }
    if (nextTermEnd < nextTermStart) {
      throw new FacultyOperationError(
        "INVALID_REQUEST",
        400,
        "Term end date must not precede term start date.",
      );
    }

    const daysSql = sql`ARRAY[${sql.join(
      nextDays.map((d) => sql`${d}::smallint`),
      sql`, `,
    )}]::smallint[]`;

    await tx.execute(sql`
      UPDATE courses
      SET code = ${nextCode},
          title = ${nextTitle},
          department = ${nextDept},
          semester = ${nextSem},
          section = ${nextSec},
          room = ${nextRoom},
          days_of_week = ${daysSql},
          start_time = ${nextStart},
          end_time = ${nextEnd},
          term_start_date = ${nextTermStart}::date,
          term_end_date = ${nextTermEnd}::date,
          updated_at = clock_timestamp()
      WHERE id = ${courseId}::uuid
    `);

    await insertAuditEvent(tx, {
      action: "course.updated",
      actorFacultyId: actor.id,
      subjectType: "course",
      subjectId: courseId,
      changes: { code: nextCode, title: nextTitle, room: nextRoom, daysOfWeek: nextDays },
    });

    const refreshed = await tx.execute<RawCourseRow>(sql`
      SELECT ${courseSelectFields}
      FROM courses c
      JOIN faculty_accounts f ON f.id = c.faculty_account_id
      WHERE c.id = ${courseId}::uuid
    `);
    return projectCourse(refreshed[0]!);
  });
}

export async function archiveCourse(token: string, courseId: string) {
  return withFacultyMutation(token, async (tx, actor) => {
    const existing = await tx.execute<{ id: string; archived_at: Date | null }>(sql`
      SELECT id, archived_at FROM courses WHERE id = ${courseId}::uuid FOR UPDATE
    `);
    if (!existing[0]) {
      throw new FacultyOperationError("COURSE_NOT_FOUND", 404, "Course not found.");
    }
    if (existing[0].archived_at) return { archived: true };

    await tx.execute(sql`
      UPDATE courses SET archived_at = clock_timestamp(), updated_at = clock_timestamp()
      WHERE id = ${courseId}::uuid
    `);
    // Archive future scheduled sessions that haven't had attendance opened yet.
    await tx.execute(sql`
      UPDATE class_sessions
      SET state = 'archived', updated_at = clock_timestamp()
      WHERE course_id = ${courseId}::uuid AND state = 'scheduled'
    `);
    await insertAuditEvent(tx, {
      action: "course.archived",
      actorFacultyId: actor.id,
      subjectType: "course",
      subjectId: courseId,
      changes: { archived: true },
    });
    return { archived: true };
  });
}

export async function enrollStudentsInCourse(token: string, courseId: string, rawInput: unknown) {
  const parsed = EnrollStudentsInput.safeParse(rawInput);
  if (!parsed.success) {
    throw new FacultyOperationError(
      "INVALID_REQUEST",
      400,
      parsed.error.issues[0]?.message ?? "Check enrollment parameters.",
    );
  }
  const input = parsed.data;

  return withFacultyMutation(token, async (tx, actor) => {
    const courses = await tx.execute<{
      id: string;
      department: string | null;
      semester: number | null;
      section: string | null;
      archived_at: Date | null;
    }>(sql`
      SELECT id, department, semester, section, archived_at FROM courses WHERE id = ${courseId}::uuid FOR SHARE
    `);
    const course = courses[0];
    if (!course) throw new FacultyOperationError("COURSE_NOT_FOUND", 404, "Course not found.");
    if (course.archived_at) {
      throw new FacultyOperationError(
        "INVALID_REQUEST",
        409,
        "Cannot modify enrollment on an archived course.",
      );
    }

    let changed = 0;
    if (input.action === "enroll-matching") {
      const dept = input.department !== undefined ? input.department : course.department;
      const sem =
        input.semester !== undefined
          ? input.semester
          : course.semester === null
            ? null
            : Number(course.semester);
      const sec = input.section !== undefined ? input.section : course.section;
      const filters = [sql`archived_at IS NULL`, sql`status = 'enrolled'`];
      if (dept) filters.push(sql`department = ${dept}`);
      if (sem !== null) filters.push(sql`semester = ${sem}`);
      if (sec) filters.push(sql`upper(section) = ${sec.toUpperCase()}`);
      const rows = await tx.execute<{ student_id: string }>(sql`
        INSERT INTO course_enrollments (course_id, student_id)
        SELECT ${courseId}::uuid, id FROM students WHERE ${sql.join(filters, sql` AND `)}
        ON CONFLICT DO NOTHING
        RETURNING student_id
      `);
      changed = rows.length;
    } else if (input.action === "add") {
      const ids = input.studentIds ?? [];
      if (ids.length === 0) {
        throw new FacultyOperationError("INVALID_REQUEST", 400, "Select at least one student.");
      }
      const rows = await tx.execute<{ student_id: string }>(sql`
        INSERT INTO course_enrollments (course_id, student_id)
        SELECT ${courseId}::uuid, id FROM students
        WHERE id IN (${sql.join(
          ids.map((id) => sql`${id}::uuid`),
          sql`, `,
        )}) AND archived_at IS NULL
        ON CONFLICT DO NOTHING
        RETURNING student_id
      `);
      changed = rows.length;
    } else {
      const ids = input.studentIds ?? [];
      if (ids.length === 0) {
        throw new FacultyOperationError("INVALID_REQUEST", 400, "Select at least one student.");
      }
      const rows = await tx.execute<{ student_id: string }>(sql`
        DELETE FROM course_enrollments
        WHERE course_id = ${courseId}::uuid
          AND student_id IN (${sql.join(
            ids.map((id) => sql`${id}::uuid`),
            sql`, `,
          )})
        RETURNING student_id
      `);
      changed = rows.length;
    }

    await insertAuditEvent(tx, {
      action: `course.enrollment_${input.action}`,
      actorFacultyId: actor.id,
      subjectType: "course",
      subjectId: courseId,
      changes: { action: input.action, changed },
    });
    return { changed };
  });
}

export async function regenerateCourseSessions(token: string, courseId: string) {
  return withFacultyMutation(token, async (tx, actor) => {
    const rows = await tx.execute<{
      id: string;
      code: string;
      title: string;
      room: string | null;
      days_of_week: number[] | string;
      start_time: string;
      end_time: string;
      term_start_date: string;
      term_end_date: string;
      archived_at: Date | null;
    }>(sql`
      SELECT id, code, title, room, days_of_week, start_time, end_time,
        term_start_date::text, term_end_date::text, archived_at
      FROM courses WHERE id = ${courseId}::uuid FOR SHARE
    `);
    const course = rows[0];
    if (!course) throw new FacultyOperationError("COURSE_NOT_FOUND", 404, "Course not found.");
    if (course.archived_at) {
      throw new FacultyOperationError(
        "INVALID_REQUEST",
        409,
        "Cannot generate sessions for an archived course.",
      );
    }

    const occurrences = generateWeeklyOccurrences({
      termStartDate: course.term_start_date,
      termEndDate: course.term_end_date,
      daysOfWeek: parseDaysArray(course.days_of_week),
      startTime: course.start_time,
      endTime: course.end_time,
    });

    if (occurrences.length === 0) return { created: 0 };

    const sessionTitle = `${course.code}: ${course.title}`;
    const inserted = await tx.execute<{ id: string }>(sql`
      INSERT INTO class_sessions (
        course_id, title, course_code, room, starts_at, ends_at,
        attendance_opens_at, attendance_closes_at, state, created_by_faculty_id
      ) VALUES ${sql.join(
        occurrences.map(
          (occ) => sql`(
          ${courseId}::uuid, ${sessionTitle}, ${course.code}, ${course.room},
          ${occ.startsAt.toISOString()}::timestamptz, ${occ.endsAt.toISOString()}::timestamptz,
          ${occ.attendanceOpensAt.toISOString()}::timestamptz, ${occ.attendanceClosesAt.toISOString()}::timestamptz,
          'scheduled', ${actor.id}::uuid
        )`,
        ),
        sql`, `,
      )}
      ON CONFLICT DO NOTHING
      RETURNING id
    `);

    await insertAuditEvent(tx, {
      action: "course.sessions_generated",
      actorFacultyId: actor.id,
      subjectType: "course",
      subjectId: courseId,
      changes: { created: inserted.length },
    });
    return { created: inserted.length };
  });
}
