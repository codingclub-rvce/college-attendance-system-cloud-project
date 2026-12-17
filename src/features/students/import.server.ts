import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/server/db";
import { insertAuditEvent } from "@/lib/server/audit";
import {
  requireFacultyRead,
  withFacultyMutation,
  type FacultyMutationTx,
} from "@/lib/server/faculty-auth";
import { secretDigest as digest } from "@/lib/server/faculty-auth-crypto";
import { FacultyOperationError } from "@/lib/server/faculty-route";
import { parseCsv, ROSTER_COLUMNS } from "./csv";
import { STUDENT_FIELDS, STUDENT_LABELS, StudentInput } from "./contracts";
import { insertStudents, projectStudent, studentColumns, type StudentRow } from "./students.server";
import { REVIEW_TOKEN_PATTERN, type ImportPreviewRow, type ImportResult } from "./import-contracts";

type PlanRow = ImportPreviewRow & { student?: StudentInput };

function parseRoster(csv: string): PlanRow[] {
  let records: string[][];
  try {
    if (Buffer.byteLength(csv, "utf8") > 240_000) {
      throw new Error("Use a CSV no larger than 240 KB.");
    }
    records = parseCsv(csv);
  } catch (error) {
    throw new FacultyOperationError(
      "INVALID_REQUEST",
      400,
      error instanceof Error ? error.message : "Invalid CSV.",
    );
  }
  const header = records.shift()?.map((value) => value.trim());
  if (!header || new Set(header).size !== header.length) {
    throw new FacultyOperationError("INVALID_REQUEST", 400, "CSV headers are missing or repeated.");
  }
  const required = ["full_name", "student_id"];
  if (
    required.some((column) => !header.includes(column)) ||
    header.some((column) => !ROSTER_COLUMNS.includes(column as (typeof ROSTER_COLUMNS)[number]))
  ) {
    throw new FacultyOperationError(
      "INVALID_REQUEST",
      400,
      "Use the student template headers. Full name and Student ID are required.",
    );
  }
  if (records.length === 0 || records.length > 500) {
    throw new FacultyOperationError(
      "INVALID_REQUEST",
      400,
      "Import between 1 and 500 rows at a time.",
    );
  }

  return records.map((record, index) => {
    const raw = Object.fromEntries(header.map((column, i) => [column, record[i] ?? ""]));
    const base = {
      row: index + 2,
      name: raw.full_name ?? "",
      usn: raw.usn ?? "",
      studentId: raw.student_id ?? "",
    };
    if (record.length !== header.length) {
      return { ...base, status: "error", message: "Column count does not match the header." };
    }
    const parsed = StudentInput.safeParse({
      fullName: raw.full_name,
      usn: raw.usn,
      studentId: raw.student_id,
      department: raw.department,
      semester: raw.semester?.trim() ? Number(raw.semester) : null,
      section: raw.section,
      graduationYear: raw.graduation_year?.trim() ? Number(raw.graduation_year) : null,
      email: raw.email,
      phone: raw.phone,
      status: raw.status || "enrolled",
    });
    if (!parsed.success) {
      return {
        ...base,
        status: "error",
        message: parsed.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join(" · "),
      };
    }
    return {
      ...base,
      name: parsed.data.fullName,
      usn: parsed.data.usn ?? "",
      studentId: parsed.data.studentId,
      student: parsed.data,
      status: "create",
      message: "Ready to create.",
    };
  });
}

async function makePlan(tx: FacultyMutationTx, csv: string) {
  const plan = parseRoster(csv);
  const valid = plan.filter(
    (row): row is PlanRow & { student: StudentInput } => row.student !== undefined,
  );
  if (valid.length === 0) return plan;

  const usns = valid.map((row) => row.student.usn).filter((v): v is string => v !== null);
  const rows = await tx.execute<StudentRow>(sql`
    SELECT ${studentColumns} FROM students WHERE
      ${
        usns.length > 0
          ? sql`usn IN (${sql.join(
              usns.map((u) => sql`${u}`),
              sql`, `,
            )}) OR `
          : sql``
      }
      student_id IN (${sql.join(
        valid.map((row) => sql`${row.student.studentId}`),
        sql`, `,
      )})
  `);
  const byUsn = new Map(rows.filter((r) => r.usn).map((row) => [row.usn!, row]));
  const byStudentId = new Map(rows.map((row) => [row.student_id, row]));
  const seenUsns = new Set<string>();
  const seenIds = new Set<string>();

  for (const row of valid) {
    const input = row.student;
    const repeatedUsn = input.usn !== null && seenUsns.has(input.usn);
    if (repeatedUsn || seenIds.has(input.studentId)) {
      row.status = "error";
      const repeated = [repeatedUsn ? "USN" : "", seenIds.has(input.studentId) ? "Student ID" : ""]
        .filter(Boolean)
        .join(" and ");
      row.message = `${repeated} repeated within this CSV. Edit or remove the duplicate row.`;
    } else {
      const usnMatch = input.usn === null ? undefined : byUsn.get(input.usn);
      const studentIdMatch = byStudentId.get(input.studentId);
      const match = usnMatch ?? studentIdMatch;
      if (match) {
        const duplicateIdentity = usnMatch && studentIdMatch && usnMatch.id !== studentIdMatch.id;
        const projected = duplicateIdentity ? null : projectStudent(match);
        const exact =
          projected &&
          !projected.archivedAt &&
          Object.entries(input).every(
            ([key, value]) => projected[key as keyof StudentInput] === value,
          );
        row.status = exact ? "skip" : "error";
        row.message = exact
          ? "This student already exists with identical details."
          : !projected
            ? "USN and Student ID match different saved students. Correct the identifiers."
            : projected.archivedAt
              ? "An identifier matches an archived student. Import will not reactivate that student."
              : `An identifier matches a saved student, but these fields differ: ${STUDENT_FIELDS.filter(
                  (key) => projected[key] !== input[key],
                )
                  .map((key) => STUDENT_LABELS[key])
                  .join(", ")}.`;
      }
    }
    if (input.usn !== null) seenUsns.add(input.usn);
    seenIds.add(input.studentId);
  }
  return plan;
}

function reviewSignature(token: string, csv: string, plan: PlanRow[], nonce: string) {
  return (
    nonce +
    "." +
    createHmac("sha256", token)
      .update(JSON.stringify([nonce, digest(csv), plan]))
      .digest("base64url")
  );
}

export async function previewRoster(token: string, csv: string) {
  await requireFacultyRead(token);
  const plan = await makePlan(db, csv);
  return {
    rows: plan.map((row) => ({
      row: row.row,
      status: row.status,
      name: row.name,
      usn: row.usn,
      studentId: row.studentId,
      message: row.message,
      ...(row.student ? { profile: row.student } : {}),
    })),
    reviewToken: reviewSignature(token, csv, plan, randomUUID()),
  };
}

export async function commitRoster(
  token: string,
  csv: string,
  reviewToken: string,
  confirmed: boolean,
): Promise<ImportResult> {
  return withFacultyMutation(token, async (tx, actor) => {
    if (confirmed !== true) {
      throw new FacultyOperationError(
        "INVALID_REQUEST",
        400,
        "Confirm student roster details before importing.",
      );
    }
    if (!REVIEW_TOKEN_PATTERN.test(reviewToken)) {
      throw new FacultyOperationError("INVALID_REQUEST", 400, "Preview this CSV before importing.");
    }
    const receiptKey = digest(JSON.stringify([digest(token), digest(csv), reviewToken]));
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${receiptKey}, 0))`);
    const receipts = await tx.execute<{ result: ImportResult }>(sql`
      SELECT changes->'result' AS result FROM audit_events
      WHERE actor_faculty_id = ${actor.id}::uuid AND action = 'student.import_completed'
        AND changes->>'receiptKey' = ${receiptKey}
      LIMIT 1
    `);
    if (receipts[0]) return receipts[0].result;

    const plan = await makePlan(tx, csv);
    if (reviewSignature(token, csv, plan, reviewToken.split(".")[0]!) !== reviewToken) {
      throw new FacultyOperationError(
        "IMPORT_CHANGED",
        409,
        "The roster changed after preview. Preview the file again.",
      );
    }
    const profiles = plan.flatMap((row) =>
      row.status === "create" && row.student ? [row.student] : [],
    );
    profiles.sort((a, b) => (a.usn ?? a.studentId).localeCompare(b.usn ?? b.studentId, "en"));
    const inserted = await insertStudents(tx, profiles, actor.id, true);
    if (inserted.length !== profiles.length) {
      throw new FacultyOperationError(
        "IMPORT_CHANGED",
        409,
        "A student was added while the import was being saved. Preview the file again.",
      );
    }
    const result = {
      created: inserted.length,
      skipped: plan.filter((row) => row.status === "skip").length,
      failed: plan.filter((row) => row.status === "error").length,
      total: plan.length,
    };
    await insertAuditEvent(tx, {
      action: "student.import_completed",
      actorFacultyId: actor.id,
      subjectType: "student_import",
      subjectId: randomUUID(),
      changes: { receiptKey, result },
    });
    return result;
  });
}
