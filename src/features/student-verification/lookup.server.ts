import "server-only";
import { sql } from "drizzle-orm";
import type {
  IdentifierType,
  StudentCourseSchedule,
  StudentStatus,
  StudentUpcomingClass,
} from "./contracts";

export interface StudentLookupResult {
  found: boolean;
  status?: StudentStatus;
  department?: string | null;
  semester?: number | null;
  section?: string | null;
  courses?: StudentCourseSchedule[];
  upcomingClasses?: StudentUpcomingClass[];
}

function parseDays(raw: number[] | string): number[] {
  if (Array.isArray(raw)) return raw.map(Number);
  return raw.replace(/[{}]/g, "").split(",").filter(Boolean).map(Number);
}

/**
 * Pure read-only parameterized lookup against students, course_enrollments, and class_sessions.
 * Never returns private student details (name, email, phone, or attendance history).
 */
export async function lookupStudentSchedule(
  type: IdentifierType,
  normalizedValue: string,
): Promise<StudentLookupResult> {
  const { db } = await import("@/lib/server/db");
  const column = type === "usn" ? sql`usn` : sql`student_id`;

  const rows = await db.execute<{
    id: string;
    status: string;
    department: string | null;
    semester: number | null;
    section: string | null;
  }>(sql`
    SELECT id, status, department, semester, section
    FROM students
    WHERE ${column} = ${normalizedValue} AND archived_at IS NULL
    LIMIT 2
  `);

  if (rows.length === 0) return { found: false };
  if (rows.length > 1) throw new Error("Data integrity error: duplicate identifier match found.");

  const student = rows[0]!;
  if (student.status !== "enrolled" && student.status !== "inactive") {
    throw new Error(`Data integrity error: unrecognized status '${student.status}'.`);
  }

  const courseRows = await db.execute<{
    id: string;
    code: string;
    title: string;
    room: string | null;
    days_of_week: number[] | string;
    start_time: string;
    end_time: string;
    faculty_name: string;
  }>(sql`
    SELECT c.id, c.code, c.title, c.room, c.days_of_week, c.start_time, c.end_time,
      f.full_name AS faculty_name
    FROM course_enrollments ce
    JOIN courses c ON c.id = ce.course_id
    JOIN faculty_accounts f ON f.id = c.faculty_account_id
    WHERE ce.student_id = ${student.id}::uuid AND c.archived_at IS NULL
    ORDER BY c.code, c.title
  `);

  const upcomingRows = await db.execute<{
    id: string;
    title: string;
    course_code: string | null;
    room: string | null;
    starts_at: Date | string;
    ends_at: Date | string;
    state: "scheduled" | "open";
  }>(sql`
    SELECT cs.id, cs.title, cs.course_code, cs.room, cs.starts_at, cs.ends_at, cs.state
    FROM class_sessions cs
    JOIN course_enrollments ce ON ce.course_id = cs.course_id
    WHERE ce.student_id = ${student.id}::uuid
      AND cs.state IN ('scheduled', 'open')
      AND cs.ends_at >= clock_timestamp()
      AND cs.starts_at <= clock_timestamp() + interval '14 days'
    ORDER BY cs.starts_at ASC, cs.id ASC
    LIMIT 12
  `);

  return {
    found: true,
    status: student.status,
    department: student.department,
    semester: student.semester === null ? null : Number(student.semester),
    section: student.section,
    courses: courseRows.map((c) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      room: c.room,
      daysOfWeek: parseDays(c.days_of_week),
      startTime: c.start_time,
      endTime: c.end_time,
      facultyName: c.faculty_name,
    })),
    upcomingClasses: upcomingRows.map((u) => ({
      id: u.id,
      title: u.title,
      courseCode: u.course_code,
      room: u.room,
      startsAt: new Date(u.starts_at).toISOString(),
      endsAt: new Date(u.ends_at).toISOString(),
      state: u.state,
    })),
  };
}
