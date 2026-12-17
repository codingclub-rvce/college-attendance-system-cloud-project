import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { insertAuditEvent } from "@/lib/server/audit";
import { apiError } from "@/lib/api/response";
import {
  FacultyAuthError,
  requireFacultyRead,
  withFacultyMutation,
} from "@/lib/server/faculty-auth";
import { facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { dumpDatabase } from "@/lib/server/db/backup";

export const runtime = "nodejs";

let preparing = false;

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  let ownsSlot = false;
  try {
    await requireFacultyRead(auth.token);
    if (preparing) {
      return apiError(
        {
          code: "CLASS_SERVICE_UNAVAILABLE",
          message: "A database backup is already being prepared.",
        },
        503,
      );
    }
    preparing = true;
    ownsSlot = true;

    const dump = await dumpDatabase(request.signal);
    const timestamp = new Date().toISOString().replaceAll(":", "-");
    await withFacultyMutation(auth.token, (tx, actor) =>
      insertAuditEvent(tx, {
        action: "database.backup_prepared",
        actorFacultyId: actor.id,
        subjectType: "database_backup",
        subjectId: randomUUID(),
        changes: { bytes: dump.length },
      }),
    );
    return new NextResponse(new Uint8Array(dump), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="rvce-attendance-${timestamp}.dump"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof FacultyAuthError) return facultyOperationError(error);
    return apiError(
      {
        code: "CLASS_SERVICE_UNAVAILABLE",
        message: "Could not prepare the database backup. Try again shortly.",
      },
      503,
    );
  } finally {
    if (ownsSlot) preparing = false;
  }
}
