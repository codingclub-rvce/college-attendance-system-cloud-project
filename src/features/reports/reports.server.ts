import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { insertAuditEvent } from "@/lib/server/audit";
import { requireFacultyRead, withFacultyMutation } from "@/lib/server/faculty-auth";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import { parseRfc3339Instant } from "@/features/classes/contracts";
import { csvCell } from "@/features/students/csv";
import { attendanceEditToken } from "@/features/attendance/corrections.server";
import { ReportFilters, ReportQuery, type AttendanceReport, type ReportRow } from "./contracts";

const PAGE_SIZE = 50;
const EXPORT_LIMIT = 10000;
const checkInUtc = sql`to_char(a.checked_in_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

const cursorSchema = z
  .object({
    at: z
      .string()
      .max(40)
      .refine((value) => parseRfc3339Instant(value).ok),
    id: z.guid(),
    scope: z.string().length(64),
    direction: z.enum(["next", "previous"]).default("next"),
  })
  .strict();

function reportConditions(filters: ReportFilters) {
  const conditions = [sql`true`];
  if (filters.courseId) conditions.push(sql`cs.course_id = ${filters.courseId}::uuid`);
  if (filters.classSessionId) {
    conditions.push(sql`a.class_session_id = ${filters.classSessionId}::uuid`);
  }
  if (filters.studentId) conditions.push(sql`a.student_id = ${filters.studentId}::uuid`);
  if (filters.q) {
    conditions.push(
      sql`(strpos(lower(st.full_name), lower(${filters.q})) > 0 OR strpos(lower(coalesce(st.usn, '')), lower(${filters.q})) > 0)`,
    );
  }
  if (filters.state === "recorded") conditions.push(sql`a.state = 'recorded'`);
  if (filters.from) {
    conditions.push(
      sql`a.checked_in_at >= ((${filters.from.slice(0, 10)}::date + ${filters.from.length > 10 ? filters.from.slice(11) : "00:00"}::time) AT TIME ZONE 'Asia/Kolkata')`,
    );
  }
  if (filters.to) {
    conditions.push(
      filters.to.length > 10
        ? sql`a.checked_in_at < ((${filters.to.slice(0, 10)}::date + ${filters.to.slice(11)}::time + interval '1 minute') AT TIME ZONE 'Asia/Kolkata')`
        : sql`a.checked_in_at < ((${filters.to}::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')`,
    );
  }
  if (filters.department) conditions.push(sql`st.department = ${filters.department}`);
  if (filters.semester) conditions.push(sql`st.semester = ${filters.semester}`);
  if (filters.section) conditions.push(sql`upper(st.section) = ${filters.section}`);
  if (filters.graduationYear) conditions.push(sql`st.graduation_year = ${filters.graduationYear}`);
  return sql.join(conditions, sql` AND `);
}

function decodeCursor(value: string, scope: string) {
  try {
    const cursor = cursorSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
    if (cursor.scope !== scope) throw new Error("Cursor scope changed");
    return cursor;
  } catch {
    throw new FacultyOperationError("INVALID_REQUEST", 400, "Return to the first report page.");
  }
}

export async function reportFilterOptions(token: string) {
  await requireFacultyRead(token);
  const [classes, courses] = await Promise.all([
    db.execute<{
      id: string;
      title: string;
      course_code: string | null;
      date: string;
      state: string;
    }>(
      sql`
        SELECT id, title, course_code,
          to_char(starts_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS date, state
        FROM class_sessions
        ORDER BY starts_at DESC, id DESC
        LIMIT 200
      `,
    ),
    db.execute<{ id: string; code: string; title: string }>(sql`
      SELECT id, code, title FROM courses
      WHERE archived_at IS NULL
      ORDER BY code, title
    `),
  ]);
  return { classes, courses };
}

export async function attendanceReport(
  token: string,
  input: ReportQuery,
): Promise<AttendanceReport> {
  await requireFacultyRead(token);
  const parsed = ReportQuery.safeParse(input);
  if (!parsed.success) {
    throw new FacultyOperationError("INVALID_REQUEST", 400, "Check the report filters.");
  }
  const { cursor, ...filters } = parsed.data;
  const scope = createHash("sha256").update(JSON.stringify(filters)).digest("hex");
  const after = cursor ? decodeCursor(cursor, scope) : null;
  const backwards = after?.direction === "previous";
  const comparison = backwards ? sql`>` : sql`<`;
  const opposite = backwards ? sql`<` : sql`>`;
  const order = backwards ? sql`ASC` : sql`DESC`;
  const pageCondition = after
    ? sql`(checked_at, id) ${comparison} (${after.at}::timestamptz, ${after.id}::uuid)`
    : sql`true`;

  const [result] = await db.execute<{
    items: (Omit<ReportRow, "editToken"> & { stateVersion: string })[];
    totals: AttendanceReport["totals"];
    has_other_side: boolean;
  }>(sql`
    WITH filtered AS MATERIALIZED (
      SELECT a.id, a.class_session_id AS "classSessionId", a.student_id AS "studentId",
        a.checked_in_at AS checked_at, a.state, a.student_status_at_checkin,
        a.input_method, a.state_changed_at
      FROM attendance a
      JOIN class_sessions cs ON cs.id = a.class_session_id
      JOIN students st ON st.id = a.student_id
      WHERE ${reportConditions(filters)}
    ), page AS MATERIALIZED (
      SELECT * FROM filtered WHERE ${pageCondition}
      ORDER BY checked_at ${order}, id ${order} LIMIT ${PAGE_SIZE + 1}
    ), class_counts AS (
      SELECT "classSessionId", count(*)::integer AS total FROM filtered
      WHERE state = 'recorded' AND "classSessionId" IN (SELECT "classSessionId" FROM page)
      GROUP BY "classSessionId"
    ), student_counts AS (
      SELECT "studentId", count(*)::integer AS total FROM filtered
      WHERE state = 'recorded' AND "studentId" IN (SELECT "studentId" FROM page)
      GROUP BY "studentId"
    ), page_details AS (
      SELECT p.id, p."classSessionId", cs.title AS "classTitle", cs.course_code AS "courseCode",
        p."studentId", st.full_name AS "studentName", st.usn, st.department, st.semester, st.section,
        st.graduation_year AS "graduationYear", p.checked_at,
        to_char(p.checked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "checkedInAt",
        p.student_status_at_checkin AS "studentStatusAtCheckin",
        p.input_method AS "inputMethod", p.state,
        extract(epoch FROM p.state_changed_at)::text AS "stateVersion",
        coalesce(cc.total, 0) AS "classAttendance", coalesce(sc.total, 0) AS "studentAttendance"
      FROM page p
      JOIN class_sessions cs ON cs.id = p."classSessionId"
      JOIN students st ON st.id = p."studentId"
      LEFT JOIN class_counts cc ON cc."classSessionId" = p."classSessionId"
      LEFT JOIN student_counts sc ON sc."studentId" = p."studentId"
    )
    SELECT
      (SELECT coalesce(jsonb_agg(to_jsonb(page_details) - 'checked_at' ORDER BY checked_at ${order}, id ${order}), '[]'::jsonb)
        FROM page_details) AS items,
      (SELECT jsonb_build_object(
        'checkIns', count(*), 'uniqueStudents', count(DISTINCT "studentId"), 'classes', count(DISTINCT "classSessionId")
      ) FROM filtered WHERE state = 'recorded') AS totals,
      ${
        after
          ? sql`EXISTS (
        SELECT 1 FROM filtered f WHERE (f.checked_at, f.id) ${opposite} (
          SELECT checked_at, id FROM page ORDER BY checked_at ${order}, id ${order} LIMIT 1
        )
      )`
          : sql`false`
      } AS has_other_side
  `);
  if (!result) throw new Error("Report query returned no result.");

  const items = result.items.slice(0, PAGE_SIZE).map(({ stateVersion, ...row }) => ({
    ...row,
    editToken: attendanceEditToken(row.id, row.state, stateVersion),
  }));
  if (backwards) items.reverse();
  const hasMore = result.items.length > PAGE_SIZE;
  const hasOtherSide = result.has_other_side;
  const encode = (row: ReportRow | undefined, direction: "next" | "previous") =>
    row
      ? Buffer.from(JSON.stringify({ at: row.checkedInAt, id: row.id, scope, direction })).toString(
          "base64url",
        )
      : null;

  return {
    items,
    totals: result.totals,
    nextCursor: (backwards ? hasOtherSide : hasMore) ? encode(items.at(-1), "next") : null,
    previousCursor: (backwards ? hasMore : hasOtherSide) ? encode(items[0], "previous") : null,
  };
}

const exportColumns = [
  "attendance_id",
  "class_session_id",
  "course_code",
  "class_title",
  "student_record_id",
  "student_name",
  "usn",
  "department",
  "semester",
  "section",
  "graduation_year",
  "checked_in_at_utc",
  "student_status_at_checkin",
  "input_method",
  "attendance_state",
] as const;

type ExportRow = Record<(typeof exportColumns)[number], string | number | null>;

export async function exportAttendance(token: string, input: ReportFilters) {
  return withFacultyMutation(token, async (tx, actor) => {
    const parsed = ReportFilters.safeParse(input);
    if (!parsed.success) {
      throw new FacultyOperationError("INVALID_REQUEST", 400, "Check the report filters.");
    }
    const filters = parsed.data;
    const rows = await tx.execute<ExportRow>(sql`
      SELECT a.id AS attendance_id, a.class_session_id, cs.course_code, cs.title AS class_title,
        a.student_id AS student_record_id, st.full_name AS student_name, st.usn, st.department,
        st.semester, st.section, st.graduation_year, ${checkInUtc} AS checked_in_at_utc,
        a.student_status_at_checkin, a.input_method, a.state AS attendance_state
      FROM attendance a
      JOIN class_sessions cs ON cs.id = a.class_session_id
      JOIN students st ON st.id = a.student_id
      WHERE ${reportConditions(filters)}
      ORDER BY a.checked_in_at DESC, a.id DESC LIMIT ${EXPORT_LIMIT + 1}
    `);
    if (rows.length > EXPORT_LIMIT) {
      throw new FacultyOperationError(
        "EXPORT_TOO_LARGE",
        413,
        "Narrow the filters to export at most 10,000 check-ins.",
      );
    }
    const lines = [
      exportColumns.join(","),
      ...rows.map((row) => exportColumns.map((key) => csvCell(row[key] ?? "")).join(",")),
    ];
    await insertAuditEvent(tx, {
      action: "report.exported",
      actorFacultyId: actor.id,
      subjectType: "report",
      subjectId: randomUUID(),
      changes: { filters, rows: rows.length },
    });
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  });
}
