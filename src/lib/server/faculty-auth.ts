import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { ALLOWED_DEPARTMENTS } from "@/lib/college-fields";
import { consumeRequestBudget } from "./request-budget";
import {
  hashPassword,
  secretDigest as digest,
  verifyPassword,
} from "@/lib/server/faculty-auth-crypto";

export const FACULTY_SESSION_SECONDS = 8 * 60 * 60;
const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MINUTES = 15;
export const FACULTY_API_LIMIT = 180;
const FACULTY_API_WINDOW_SECONDS = 60;

// Constant-time fallback verifier when an email does not exist.
const DUMMY_PASSWORD_HASH =
  "pbkdf2-sha256$600000$AAAAAAAAAAAAAAAAAAAAAA$0000000000000000000000000000000000000000000000000000000000000000";

export class FacultyAuthError extends Error {
  constructor(
    public readonly code:
      | "FACULTY_AUTH_REQUIRED"
      | "FACULTY_ACCESS_DENIED"
      | "FACULTY_AUTH_UNAVAILABLE",
  ) {
    super(code);
  }
}

export class FacultyMutationUnavailableError extends Error {
  constructor() {
    super("FACULTY_MUTATION_UNAVAILABLE");
    this.name = "FacultyMutationUnavailableError";
  }
}

export class FacultyApiRateLimitUnavailableError extends Error {
  constructor() {
    super("FACULTY_API_RATE_LIMIT_UNAVAILABLE");
    this.name = "FacultyApiRateLimitUnavailableError";
  }
}

export type FacultyActor = {
  id: string;
  email: string;
  fullName: string;
  employeeId: string | null;
  department: string | null;
};

export type FacultyMutationTx = Pick<typeof db, "execute">;

type FacultySessionRow = {
  id: string;
  faculty_account_id: string;
  authorization_version: string;
  current_version: string;
  enabled: boolean;
  email: string;
  full_name: string;
  employee_id: string | null;
  department: string | null;
  expires_at: Date | string;
};

export type FacultyAccountSummary = {
  id: string;
  email: string;
  fullName: string;
  employeeId: string | null;
  department: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export const ChangeOwnPasswordInput = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password.").max(256),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(256, "New password cannot exceed 256 characters."),
  })
  .strict();

export const CreateFacultyAccountInput = z
  .object({
    email: z.string().trim().email("Enter a valid faculty email address.").max(128),
    fullName: z
      .string()
      .trim()
      .min(1, "Enter the faculty member's full name.")
      .max(160)
      .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), "Control characters are not allowed."),
    employeeId: z.preprocess(
      (v) => (typeof v === "string" && !v.trim() ? null : v),
      z
        .string()
        .trim()
        .min(1)
        .max(64)
        .transform((v) => v.toUpperCase())
        .nullable()
        .default(null),
    ),
    department: z.preprocess(
      (v) => (typeof v === "string" && !v.trim() ? null : v),
      z.enum(ALLOWED_DEPARTMENTS).nullable().default(null),
    ),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(256, "Password cannot exceed 256 characters."),
  })
  .strict();

export const UpdateFacultyAccountInput = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, "Full name cannot be empty.")
      .max(160)
      .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), "Control characters are not allowed.")
      .optional(),
    employeeId: z
      .preprocess(
        (v) => (typeof v === "string" && !v.trim() ? null : v),
        z
          .string()
          .trim()
          .min(1)
          .max(64)
          .transform((v) => v.toUpperCase())
          .nullable(),
      )
      .optional(),
    department: z
      .preprocess(
        (v) => (typeof v === "string" && !v.trim() ? null : v),
        z.enum(ALLOWED_DEPARTMENTS).nullable(),
      )
      .optional(),
    enabled: z.boolean().optional(),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(256)
      .optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, "Provide at least one field to update.");

export function sessionTokenHash(token: string) {
  return digest(token);
}

export async function consumeFacultyApiRequest(token: string) {
  const actor = await requireFacultyRead(token);
  const bucket = digest(`faculty-api:operations:${actor.id}`);
  try {
    return await consumeRequestBudget(db, bucket, FACULTY_API_LIMIT, FACULTY_API_WINDOW_SECONDS);
  } catch {
    throw new FacultyApiRateLimitUnavailableError();
  }
}

async function recordLoginAttempt(bucket: string, limit = LOGIN_LIMIT) {
  const result = await db.execute<{ attempts: number; blocked_until: Date | null }>(sql`
    INSERT INTO faculty_login_attempts (bucket, window_started_at, attempts, blocked_until)
    VALUES (${bucket}, clock_timestamp(), 1, NULL)
    ON CONFLICT (bucket) DO UPDATE SET
      attempts = CASE
        WHEN faculty_login_attempts.window_started_at < clock_timestamp() - make_interval(mins => ${LOGIN_WINDOW_MINUTES}) THEN 1
        ELSE LEAST(${limit + 1}, faculty_login_attempts.attempts::integer + 1)
      END,
      window_started_at = CASE
        WHEN faculty_login_attempts.window_started_at < clock_timestamp() - make_interval(mins => ${LOGIN_WINDOW_MINUTES}) THEN clock_timestamp()
        ELSE faculty_login_attempts.window_started_at
      END,
      blocked_until = CASE
        WHEN faculty_login_attempts.blocked_until > clock_timestamp() THEN faculty_login_attempts.blocked_until
        WHEN faculty_login_attempts.window_started_at < clock_timestamp() - make_interval(mins => ${LOGIN_WINDOW_MINUTES}) THEN NULL
        WHEN faculty_login_attempts.attempts >= ${limit} THEN clock_timestamp() + make_interval(mins => ${LOGIN_WINDOW_MINUTES})
        ELSE NULL
      END
    RETURNING attempts, blocked_until
  `);
  const row = result[0];
  return (
    !row ||
    Number(row.attempts) > limit ||
    (row.blocked_until instanceof Date && row.blocked_until > new Date())
  );
}

export async function createFacultySession(
  emailInput: string,
  password: string,
  clientIp: string | null = null,
) {
  const email = emailInput.trim().toLowerCase();
  const baseBucket = digest(`faculty-login:${email}`);
  let limited: boolean;
  try {
    limited = clientIp
      ? await recordLoginAttempt(digest(`${baseBucket}:${clientIp}`))
      : await recordLoginAttempt(baseBucket);
    if (clientIp && !limited) {
      limited = await recordLoginAttempt(digest(`${baseBucket}:all-clients`), 60);
    }
  } catch {
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  }
  if (limited) return { status: "limited" as const };

  let account: {
    id: string;
    email: string;
    full_name: string;
    employee_id: string | null;
    department: string | null;
    password_hash: string;
    enabled: boolean;
    authorization_version: string;
  } | null = null;
  try {
    const rows = await db.execute<{
      id: string;
      email: string;
      full_name: string;
      employee_id: string | null;
      department: string | null;
      password_hash: string;
      enabled: boolean;
      authorization_version: string;
    }>(sql`
      SELECT id, email, full_name, employee_id, department, password_hash, enabled, authorization_version::text
      FROM faculty_accounts
      WHERE email = ${email}
      LIMIT 1
    `);
    account = rows[0] ?? null;
  } catch {
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  }

  const validPassword = await verifyPassword(
    password,
    account ? account.password_hash : DUMMY_PASSWORD_HASH,
  );
  if (!account || !account.enabled || !validPassword) {
    return { status: "denied" as const };
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = digest(token);
  try {
    const version = await db.transaction(async (tx) => {
      const accounts = await tx.execute<{ enabled: boolean; authorization_version: string }>(sql`
        SELECT enabled, authorization_version::text FROM faculty_accounts
        WHERE id = ${account.id}::uuid FOR UPDATE
      `);
      const current = accounts[0];
      if (!current?.enabled) return null;
      await tx.execute(sql`
        DELETE FROM faculty_sessions WHERE id IN (
          SELECT id FROM faculty_sessions
          WHERE faculty_account_id = ${account.id}::uuid AND expires_at <= clock_timestamp()
          ORDER BY expires_at LIMIT 100
        )
      `);
      const rows = await tx.execute<{ authorization_version: string }>(sql`
        INSERT INTO faculty_sessions (token_hash, faculty_account_id, authorization_version, expires_at)
        VALUES (${tokenHash}, ${account.id}::uuid, ${current.authorization_version}::bigint, clock_timestamp() + interval '8 hours')
        RETURNING authorization_version::text
      `);
      await tx.execute(
        sql`DELETE FROM faculty_login_attempts WHERE bucket = ${clientIp ? digest(`${baseBucket}:${clientIp}`) : baseBucket}`,
      );
      return rows[0]?.authorization_version ?? null;
    });
    if (!version) return { status: "denied" as const };
    return { status: "ok" as const, token };
  } catch {
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  }
}

async function sessionCandidate(token: string) {
  const rows = await db.execute<{ faculty_account_id: string }>(sql`
    SELECT faculty_account_id FROM faculty_sessions WHERE token_hash = ${digest(token)}
  `);
  return rows[0]?.faculty_account_id ?? null;
}

export async function readFacultySession(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  try {
    const rows = await db.execute<FacultySessionRow>(sql`
      SELECT s.id, s.faculty_account_id, s.authorization_version::text,
        a.authorization_version::text AS current_version, a.enabled,
        a.email, a.full_name, a.employee_id, a.department, s.expires_at
      FROM faculty_sessions s
      JOIN faculty_accounts a ON a.id = s.faculty_account_id
      WHERE s.token_hash = ${digest(token)} AND s.expires_at > clock_timestamp()
    `);
    const session = rows[0];
    if (!session) return null;
    if (!session.enabled || session.authorization_version !== session.current_version) return null;
    return {
      faculty: {
        id: session.faculty_account_id,
        email: session.email,
        fullName: session.full_name,
        employeeId: session.employee_id,
        department: session.department,
      },
      expiresAt: new Date(session.expires_at),
    };
  } catch {
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  }
}

export async function requireFacultyRead(token: string): Promise<FacultyActor> {
  const session = await readFacultySession(token);
  if (!session) throw new FacultyAuthError("FACULTY_AUTH_REQUIRED");
  return session.faculty;
}

export async function withFacultyMutation<T>(
  token: string,
  operation: (tx: FacultyMutationTx, actor: FacultyActor) => Promise<T>,
): Promise<T> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new FacultyAuthError("FACULTY_AUTH_REQUIRED");
  const accountId = await sessionCandidate(token).catch(() => {
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  });
  if (!accountId) throw new FacultyAuthError("FACULTY_AUTH_REQUIRED");

  let operationFailed = false;
  let operationCompleted = false;
  let operationError: unknown;
  try {
    return await db.transaction(async (tx) => {
      const accounts = await tx.execute<{
        enabled: boolean;
        authorization_version: string;
        email: string;
        full_name: string;
        employee_id: string | null;
        department: string | null;
      }>(sql`
        SELECT enabled, authorization_version::text, email, full_name, employee_id, department
        FROM faculty_accounts
        WHERE id = ${accountId}::uuid FOR SHARE
      `);
      const account = accounts[0];
      const sessions = await tx.execute<{
        authorization_version: string;
        expires_at: Date | string;
      }>(sql`
        SELECT authorization_version::text, expires_at FROM faculty_sessions
        WHERE token_hash = ${digest(token)} AND faculty_account_id = ${accountId}::uuid FOR SHARE
      `);
      const session = sessions[0];
      const time = await tx.execute<{ accepted_at: Date | string }>(
        sql`SELECT clock_timestamp() AS accepted_at`,
      );
      if (
        !account ||
        !session ||
        !account.enabled ||
        session.authorization_version !== account.authorization_version ||
        !(new Date(session.expires_at).getTime() > new Date(time[0]!.accepted_at).getTime())
      ) {
        throw new FacultyAuthError("FACULTY_AUTH_REQUIRED");
      }
      const actor: FacultyActor = {
        id: accountId,
        email: account.email,
        fullName: account.full_name,
        employeeId: account.employee_id,
        department: account.department,
      };
      try {
        const result = await operation(tx, actor);
        operationCompleted = true;
        return result;
      } catch (error) {
        operationFailed = true;
        operationError = error;
        throw error;
      }
    });
  } catch (error) {
    if (error instanceof FacultyAuthError) throw error;
    if (operationFailed) throw operationError;
    if (operationCompleted) throw new FacultyMutationUnavailableError();
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  }
}

export async function revokeFacultySession(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const tokenHash = digest(token);
  const accountId = await sessionCandidate(token).catch(() => {
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  });
  if (!accountId) return;
  try {
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM faculty_accounts WHERE id = ${accountId}::uuid FOR UPDATE`,
      );
      await tx.execute(
        sql`SELECT id FROM faculty_sessions WHERE token_hash = ${tokenHash} FOR UPDATE`,
      );
      await tx.execute(sql`DELETE FROM faculty_sessions WHERE token_hash = ${tokenHash}`);
    });
  } catch {
    throw new FacultyAuthError("FACULTY_AUTH_UNAVAILABLE");
  }
}

export function facultySessionCookieName(secure: boolean) {
  return secure ? "__Host-faculty_session" : "faculty_session";
}

export function facultyCookie(token: string, secure: boolean) {
  return `${facultySessionCookieName(secure)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${FACULTY_SESSION_SECONDS}${secure ? "; Secure" : ""}`;
}

export function clearedFacultyCookie(secure: boolean) {
  return `${facultySessionCookieName(secure)}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}

type RawAccountRow = {
  id: string;
  email: string;
  full_name: string;
  employee_id: string | null;
  department: string | null;
  enabled: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

function projectAccount(row: RawAccountRow): FacultyAccountSummary {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    employeeId: row.employee_id,
    department: row.department,
    enabled: row.enabled,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function listFacultyAccounts(token: string): Promise<FacultyAccountSummary[]> {
  await requireFacultyRead(token);
  const rows = await db.execute<RawAccountRow>(sql`
    SELECT id, email, full_name, employee_id, department, enabled, created_at, updated_at
    FROM faculty_accounts
    ORDER BY lower(full_name) COLLATE "C", email
  `);
  return rows.map(projectAccount);
}

export async function changeOwnPassword(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ status: "ok"; newToken: string } | { status: "wrong-current-password" }> {
  const newHash = await hashPassword(newPassword);
  return withFacultyMutation(token, async (tx, actor) => {
    const rows = await tx.execute<{ password_hash: string }>(sql`
      SELECT password_hash FROM faculty_accounts WHERE id = ${actor.id}::uuid FOR UPDATE
    `);
    const current = rows[0];
    if (!current) throw new FacultyAuthError("FACULTY_AUTH_REQUIRED");
    const valid = await verifyPassword(currentPassword, current.password_hash);
    if (!valid) return { status: "wrong-current-password" as const };

    const updated = await tx.execute<{ authorization_version: string }>(sql`
      UPDATE faculty_accounts
      SET password_hash = ${newHash},
          authorization_version = authorization_version + 1,
          updated_at = clock_timestamp()
      WHERE id = ${actor.id}::uuid
      RETURNING authorization_version::text
    `);
    const newVersion = updated[0]!.authorization_version;
    await tx.execute(sql`
      DELETE FROM faculty_sessions WHERE faculty_account_id = ${actor.id}::uuid
    `);
    const newToken = randomBytes(32).toString("base64url");
    await tx.execute(sql`
      INSERT INTO faculty_sessions (token_hash, faculty_account_id, authorization_version, expires_at)
      VALUES (${digest(newToken)}, ${actor.id}::uuid, ${newVersion}::bigint, clock_timestamp() + interval '8 hours')
    `);
    await tx.execute(sql`
      INSERT INTO audit_events (action, actor_type, actor_faculty_id, actor_scanner_session_id, subject_type, subject_id, changes)
      VALUES ('faculty.password_changed', 'faculty', ${actor.id}::uuid, NULL, 'faculty_account', ${actor.id}::uuid, '{"selfService":true}'::jsonb)
    `);
    return { status: "ok" as const, newToken };
  });
}

export async function createFacultyAccount(
  token: string,
  input: z.infer<typeof CreateFacultyAccountInput>,
): Promise<FacultyAccountSummary> {
  const passwordHash = await hashPassword(input.password);
  const email = input.email.trim().toLowerCase();
  return withFacultyMutation(token, async (tx, actor) => {
    const rows = await tx.execute<RawAccountRow>(sql`
      INSERT INTO faculty_accounts (email, full_name, employee_id, department, password_hash)
      VALUES (${email}, ${input.fullName}, ${input.employeeId}, ${input.department}, ${passwordHash})
      RETURNING id, email, full_name, employee_id, department, enabled, created_at, updated_at
    `);
    const created = projectAccount(rows[0]!);
    await tx.execute(sql`
      INSERT INTO audit_events (action, actor_type, actor_faculty_id, actor_scanner_session_id, subject_type, subject_id, changes)
      VALUES (
        'faculty.account_created',
        'faculty',
        ${actor.id}::uuid,
        NULL,
        'faculty_account',
        ${created.id}::uuid,
        ${JSON.stringify({ email: created.email, fullName: created.fullName, department: created.department })}::jsonb
      )
    `);
    return created;
  });
}

export async function updateFacultyAccount(
  token: string,
  accountId: string,
  input: z.infer<typeof UpdateFacultyAccountInput>,
): Promise<FacultyAccountSummary | { error: string; status: number }> {
  const newHash = input.newPassword ? await hashPassword(input.newPassword) : null;
  return withFacultyMutation(token, async (tx, actor) => {
    if (accountId === actor.id && input.enabled === false) {
      return { error: "You cannot disable your own active faculty account.", status: 409 };
    }
    if (accountId === actor.id && newHash !== null) {
      return { error: "Use the Change Password form to update your own password.", status: 409 };
    }
    const existing = await tx.execute<RawAccountRow>(sql`
      SELECT id, email, full_name, employee_id, department, enabled, created_at, updated_at
      FROM faculty_accounts WHERE id = ${accountId}::uuid FOR UPDATE
    `);
    if (!existing[0]) return { error: "Faculty account not found.", status: 404 };
    const current = existing[0];
    const nextFullName = input.fullName ?? current.full_name;
    const nextEmployeeId = input.employeeId !== undefined ? input.employeeId : current.employee_id;
    const nextDepartment = input.department !== undefined ? input.department : current.department;
    const nextEnabled = input.enabled !== undefined ? input.enabled : current.enabled;
    const bumpVersion = Boolean(newHash) || (current.enabled && !nextEnabled);

    const updated = await tx.execute<RawAccountRow>(sql`
      UPDATE faculty_accounts
      SET full_name = ${nextFullName},
          employee_id = ${nextEmployeeId},
          department = ${nextDepartment},
          enabled = ${nextEnabled},
          password_hash = coalesce(${newHash}, password_hash),
          authorization_version = CASE WHEN ${bumpVersion} THEN authorization_version + 1 ELSE authorization_version END,
          updated_at = clock_timestamp()
      WHERE id = ${accountId}::uuid
      RETURNING id, email, full_name, employee_id, department, enabled, created_at, updated_at
    `);
    if (bumpVersion) {
      await tx.execute(
        sql`DELETE FROM faculty_sessions WHERE faculty_account_id = ${accountId}::uuid`,
      );
    }
    await tx.execute(sql`
      INSERT INTO audit_events (action, actor_type, actor_faculty_id, actor_scanner_session_id, subject_type, subject_id, changes)
      VALUES (
        'faculty.account_updated',
        'faculty',
        ${actor.id}::uuid,
        NULL,
        'faculty_account',
        ${accountId}::uuid,
        ${JSON.stringify({
          enabled: nextEnabled,
          passwordReset: Boolean(newHash),
          department: nextDepartment,
        })}::jsonb
      )
    `);
    return projectAccount(updated[0]!);
  });
}
