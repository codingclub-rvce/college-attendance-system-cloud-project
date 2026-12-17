import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { z } from "zod";
import { insertAuditEvent } from "@/lib/server/audit";
import { withFacultyMutation } from "@/lib/server/faculty-auth";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import { csvCell } from "./csv";
import { ExportInput } from "./export-contracts";
import { studentColumns, studentFilters, type StudentRow } from "./students.server";

export async function exportStudents(token: string, input: z.infer<typeof ExportInput>) {
  return withFacultyMutation(token, async (tx, actor) => {
    const parsed = ExportInput.safeParse(input);
    if (!parsed.success) {
      throw new FacultyOperationError(
        "INVALID_REQUEST",
        400,
        "Choose valid filters and at least one export column.",
      );
    }
    const { filters, columns } = parsed.data;
    const rows = await tx.execute<StudentRow>(sql`
      SELECT ${studentColumns} FROM students
      WHERE ${sql.join(studentFilters(filters), sql` AND `)}
      ORDER BY lower(full_name) COLLATE "C", id LIMIT 10001
    `);
    if (rows.length > 10000) {
      throw new FacultyOperationError(
        "EXPORT_TOO_LARGE",
        413,
        "More than 10,000 students match. Narrow the filters and export again.",
      );
    }
    const lines = [
      columns.map(csvCell).join(","),
      ...rows.map((row) =>
        columns
          .map((key) => csvCell(key === "record_id" ? row.id : String(row[key] ?? "")))
          .join(","),
      ),
    ];
    await insertAuditEvent(tx, {
      action: "student.exported",
      actorFacultyId: actor.id,
      subjectType: "student_export",
      subjectId: randomUUID(),
      changes: { filters, columns, rows: rows.length },
    });
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  });
}
