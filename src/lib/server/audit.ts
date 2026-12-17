import "server-only";
import { sql } from "drizzle-orm";
import type { FacultyMutationTx } from "./faculty-auth";

export type AuditSubjectType =
  | "class_session"
  | "course"
  | "student"
  | "student_import"
  | "student_export"
  | "report"
  | "attendance"
  | "faculty_account"
  | "database_backup";

export type FacultyAuditEvent = {
  action: string;
  actorFacultyId: string;
  subjectId: string;
  subjectType?: AuditSubjectType;
  changes: Record<string, unknown>;
};

export async function insertAuditEvent(tx: FacultyMutationTx, data: FacultyAuditEvent) {
  await insertAuditEvents(tx, [data]);
}

export async function insertAuditEvents(tx: FacultyMutationTx, events: FacultyAuditEvent[]) {
  if (events.length === 0) return;
  await tx.execute(sql`
    INSERT INTO audit_events (
      action,
      actor_type,
      actor_faculty_id,
      actor_scanner_session_id,
      subject_type,
      subject_id,
      changes
    ) VALUES ${sql.join(
      events.map(
        (event) => sql`(
        ${event.action}, 'faculty', ${event.actorFacultyId}::uuid, NULL,
        ${event.subjectType ?? "class_session"}, ${event.subjectId}::uuid, ${JSON.stringify(event.changes)}::jsonb
      )`,
      ),
      sql`, `,
    )}
  `);
}
