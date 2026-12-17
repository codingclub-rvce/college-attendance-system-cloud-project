import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/server/db";
import { insertAuditEvent } from "@/lib/server/audit";
import { withFacultyMutation } from "@/lib/server/faculty-auth";
import { secretDigest as digest } from "@/lib/server/faculty-auth-crypto";
import { consumeRequestBudget } from "@/lib/server/request-budget";
import {
  lockClassRow,
  lockClassScannerAccess,
  rotateScannerAccessVersion,
} from "@/features/classes/queries.server";
import {
  ArchivedClassReadOnlyError,
  ClassNotFoundError,
  InvalidRequestError,
} from "@/features/classes/classes.server";

function passwordDigest(classId: string, password: string) {
  return digest(`class-scanner-password:${classId}:${password}`);
}

function generateReadableCode(): string {
  const part1 = randomBytes(2).toString("hex").toUpperCase();
  const part2 = randomBytes(2).toString("hex").toUpperCase();
  return `RVCE-${part1}-${part2}`;
}

export async function manageClassScannerAccess(
  facultyToken: string,
  classId: string,
  action: "set-password" | "revoke-sessions",
  customPassword?: string,
) {
  let password: string | null = null;
  if (action === "set-password") {
    if (customPassword !== undefined && customPassword.trim().length > 0) {
      const trimmed = customPassword.trim();
      if (trimmed.length < 4 || trimmed.length > 64) {
        throw new InvalidRequestError("Class scanner password must be 4 to 64 characters.");
      }
      password = trimmed;
    } else {
      password = generateReadableCode();
    }
  }

  return withFacultyMutation(facultyToken, async (tx, actor) => {
    const classRow = await lockClassRow(tx, classId);
    if (!classRow) throw new ClassNotFoundError("Class session not found.");
    if (classRow.state === "archived") throw new ArchivedClassReadOnlyError();

    const access = await lockClassScannerAccess(tx, classId);
    let version = access?.credentialVersion ?? "0";

    if (password !== null) {
      const rows = await tx.execute<{ credential_version: string }>(sql`
        INSERT INTO class_scanner_access (class_session_id, password_hash, changed_by_faculty_id)
        VALUES (${classId}::uuid, ${passwordDigest(classId, password)}, ${actor.id}::uuid)
        ON CONFLICT (class_session_id) DO UPDATE SET
          password_hash = EXCLUDED.password_hash,
          credential_version = class_scanner_access.credential_version + 1,
          changed_by_faculty_id = EXCLUDED.changed_by_faculty_id,
          changed_at = clock_timestamp()
        RETURNING credential_version::text
      `);
      if (!rows[0]) throw new Error("Scanner access version was not returned.");
      version = rows[0].credential_version;
    } else if (access) {
      version = await rotateScannerAccessVersion(tx, classId, actor.id);
    }

    await tx.execute(sql`
      UPDATE scanner_sessions
      SET revoked_at = clock_timestamp()
      WHERE class_session_id = ${classId}::uuid AND faculty_account_id IS NULL AND revoked_at IS NULL
    `);

    await insertAuditEvent(tx, {
      action:
        password === null ? "scanner_access.sessions_revoked" : "scanner_access.password_updated",
      actorFacultyId: actor.id,
      subjectType: "class_session",
      subjectId: classId,
      changes: { credentialVersion: { before: access?.credentialVersion ?? null, after: version } },
    });
    return { password };
  });
}

export async function unlockClassScanner(
  classId: string,
  operatorLabel: string,
  password: string,
  clientIp: string | null = null,
) {
  return db.transaction(async (tx) => {
    const classRow = await lockClassRow(tx, classId, "share");
    if (classRow?.state !== "open") return { status: "denied" as const };

    const credentials = await tx.execute<{
      password_hash: string;
      credential_version: string;
    }>(sql`
      SELECT password_hash, credential_version::text
      FROM class_scanner_access
      WHERE class_session_id = ${classId}::uuid
      FOR SHARE
    `);
    const credential = credentials[0];
    if (!credential) return { status: "denied" as const };

    const operatorKey = clientIp ? `${clientIp}:${operatorLabel}` : operatorLabel;
    const clientBudget = await consumeRequestBudget(
      tx,
      digest(`scanner-unlock:${classId}:${operatorKey}`),
      20,
      60,
    );
    if (!clientBudget.allowed) {
      return { status: "limited" as const, retryAfterSeconds: clientBudget.retryAfterSeconds };
    }
    const budget = await consumeRequestBudget(tx, digest(`scanner-unlock:${classId}`), 300, 60);
    if (!budget.allowed) {
      return { status: "limited" as const, retryAfterSeconds: budget.retryAfterSeconds };
    }

    const expected = Buffer.from(credential.password_hash);
    const supplied = Buffer.from(passwordDigest(classId, password.trim()));
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      return { status: "denied" as const };
    }

    const token = randomBytes(32).toString("base64url");
    const inserted = await tx.execute<{ id: string; expires_at: Date | string }>(sql`
      WITH accepted AS (SELECT clock_timestamp() AS at)
      INSERT INTO scanner_sessions (
        class_session_id, operator_label, token_digest, credential_version, expires_at, created_at
      )
      SELECT ${classId}::uuid, ${operatorLabel}, decode(${digest(token)}, 'hex'),
        ${credential.credential_version}::bigint, at + interval '8 hours', at
      FROM accepted
      RETURNING id, expires_at
    `);
    const row = inserted[0];
    if (!row) return { status: "denied" as const };
    return {
      status: "ok" as const,
      token,
      expiresAt: new Date(row.expires_at).toISOString(),
      classTitle: classRow.title,
    };
  });
}

export async function readScannerSession(classId: string, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const rows = await db.execute<{
    title: string;
    course_code: string | null;
    room: string | null;
    expires_at: Date | string;
  }>(sql`
    SELECT cs.title, cs.course_code, cs.room, s.expires_at
    FROM scanner_sessions s
    JOIN class_scanner_access a ON a.class_session_id = s.class_session_id
    JOIN class_sessions cs ON cs.id = s.class_session_id
    WHERE s.class_session_id = ${classId}::uuid
      AND s.token_digest = decode(${digest(token)}, 'hex')
      AND s.revoked_at IS NULL
      AND s.credential_version = a.credential_version
      AND s.expires_at > clock_timestamp()
      AND cs.state = 'open'
  `);
  const row = rows[0];
  return row
    ? {
        classTitle: row.title,
        courseCode: row.course_code,
        room: row.room,
        expiresAt: new Date(row.expires_at).toISOString(),
      }
    : null;
}

export function scannerCookieName(secure: boolean, classId: string) {
  return `${secure ? "__Host-" : ""}scanner_session_${classId.toLowerCase()}`;
}
