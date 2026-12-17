import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { insertAuditEvent } from "@/lib/server/audit";
import { withFacultyMutation } from "@/lib/server/faculty-auth";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import { CorrectionInput } from "./correction-contracts";

export function attendanceEditToken(id: string, state: string, version: string) {
  return createHash("sha256")
    .update(JSON.stringify([id, state, version]))
    .digest("hex");
}

export async function correctAttendance(token: string, id: string, input: CorrectionInput) {
  return withFacultyMutation(token, async (tx, actor) => {
    const correction = CorrectionInput.safeParse(input);
    if (!correction.success) {
      throw new FacultyOperationError("INVALID_REQUEST", 400, "Enter a reason for the correction.");
    }
    const { state, reason, editToken } = correction.data;
    const [current] = await tx.execute<{ state: "recorded" | "voided"; version: string }>(sql`
      SELECT state, extract(epoch FROM state_changed_at)::text AS version
      FROM attendance WHERE id = ${id}::uuid FOR UPDATE
    `);
    if (!current) throw new FacultyOperationError("NOT_FOUND", 404, "Check-in no longer exists.");
    if (attendanceEditToken(id, current.state, current.version) !== editToken) {
      throw new FacultyOperationError(
        "ATTENDANCE_CHANGED",
        409,
        "This check-in changed. Reload the report before correcting it.",
      );
    }
    if (current.state === state) return { state, changed: false };

    await tx.execute(sql`
      UPDATE attendance
      SET state = ${state},
          state_changed_at = greatest(clock_timestamp(), state_changed_at + interval '1 microsecond')
      WHERE id = ${id}::uuid
    `);
    await insertAuditEvent(tx, {
      action: state === "voided" ? "attendance.voided" : "attendance.restored",
      actorFacultyId: actor.id,
      subjectType: "attendance",
      subjectId: id,
      changes: { state: { before: current.state, after: state }, reason },
    });
    return { state, changed: true };
  });
}
