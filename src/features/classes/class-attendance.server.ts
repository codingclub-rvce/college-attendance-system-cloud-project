import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { requireFacultyRead } from "@/lib/server/faculty-auth";
import { isValidUuid, parseRfc3339Instant } from "./contracts";
import { InvalidRequestError } from "./classes.server";

const cursorInput = z.object({ id: z.guid(), at: z.string().max(40) }).strict();

export interface ClassAttendeeRow extends Record<string, unknown> {
  id: string;
  student_id: string;
  full_name: string;
  usn: string | null;
  card_student_id: string;
  department: string | null;
  semester: number | null;
  section: string | null;
  graduation_year: number | null;
  email: string | null;
  phone: string | null;
  current_status: "enrolled" | "inactive";
  student_archived: boolean;
  student_status_at_checkin: "enrolled" | "inactive";
  checked_in_at: string;
  input_method: string;
  state: "recorded" | "voided";
  operator_label: string;
}

export async function classAttendance(token: string, classId: string, cursor?: string) {
  await requireFacultyRead(token);
  if (!isValidUuid(classId)) throw new InvalidRequestError("Invalid class ID.");
  let after: z.infer<typeof cursorInput> | undefined;
  if (cursor !== undefined) {
    try {
      if (cursor.length > 512) throw new Error("Cursor too long");
      after = cursorInput.parse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
      if (!parseRfc3339Instant(after.at).ok) throw new Error("Invalid timestamp");
    } catch {
      throw new InvalidRequestError("Invalid attendance page. Return to the first page.");
    }
  }
  const condition = after
    ? sql`(checked_at, id) < (${after.at}::timestamptz, ${after.id}::uuid)`
    : sql`true`;
  const [result] = await db.execute<{
    items: ClassAttendeeRow[];
    recorded: number;
    voided: number;
  }>(sql`
    WITH attendees AS MATERIALIZED (
      SELECT a.id, a.student_id, st.full_name, st.usn, st.student_id AS card_student_id,
        st.department, st.semester, st.section, st.graduation_year, st.email, st.phone,
        st.status AS current_status, st.archived_at IS NOT NULL AS student_archived,
        a.student_status_at_checkin, a.checked_in_at AS checked_at,
        to_char(a.checked_in_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS checked_in_at,
        a.input_method, a.state, s.operator_label
      FROM attendance a
      JOIN students st ON st.id = a.student_id
      JOIN scanner_sessions s ON s.id = a.scanner_session_id AND s.class_session_id = a.class_session_id
      WHERE a.class_session_id = ${classId}::uuid
    ), page AS (
      SELECT * FROM attendees WHERE ${condition} ORDER BY checked_at DESC, id DESC LIMIT 51
    )
    SELECT (SELECT coalesce(jsonb_agg(to_jsonb(page) - 'checked_at' ORDER BY checked_at DESC, id DESC), '[]'::jsonb) FROM page) AS items,
      (SELECT count(*)::integer FROM attendees WHERE state = 'recorded') AS recorded,
      (SELECT count(*)::integer FROM attendees WHERE state = 'voided') AS voided
  `);
  if (!result) throw new Error("Attendance list was not returned.");
  const items = result.items.slice(0, 50);
  const last = items[items.length - 1];
  return {
    items,
    recorded: Number(result.recorded),
    voided: Number(result.voided),
    nextCursor:
      result.items.length > 50 && last
        ? Buffer.from(JSON.stringify({ id: last.id, at: last.checked_in_at })).toString("base64url")
        : null,
  };
}
