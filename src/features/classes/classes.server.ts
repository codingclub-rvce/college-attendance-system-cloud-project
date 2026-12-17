import "server-only";
import { sql } from "drizzle-orm";
import { insertAuditEvent } from "@/lib/server/audit";
import {
  FacultyAuthError,
  FacultyMutationUnavailableError,
  requireFacultyRead,
  withFacultyMutation,
  type FacultyActor,
  type FacultyMutationTx,
} from "@/lib/server/faculty-auth";
import {
  type ClassSessionObject,
  type ValidatedCreateClassInput,
  type ValidatedListQuery,
  type ValidatedUpdateClassInput,
  decodeCursor,
  encodeCursor,
  isValidUuid,
  projectClassSession,
} from "./contracts";
import { generateEditToken } from "./edit-token.server";
import {
  archiveClassRow,
  getClassById,
  insertClassRow,
  listClassesInRangeQuery,
  listClassesQuery,
  lockClassRow,
  lockClassScannerAccess,
  rotateScannerAccessVersion,
  updateClassRow,
} from "./queries.server";

export class ClassNotFoundError extends Error {
  readonly code = "CLASS_NOT_FOUND" as const;
  constructor(message = "Class session not found.") {
    super(message);
    this.name = "ClassNotFoundError";
  }
}

export class ClassChangedError extends Error {
  readonly code = "CLASS_CHANGED" as const;
  constructor(message = "This class session changed. Reload it before saving.") {
    super(message);
    this.name = "ClassChangedError";
  }
}

export class InvalidClassTransitionError extends Error {
  readonly code = "INVALID_CLASS_TRANSITION" as const;
  constructor(message = "Requested class state transition is invalid.") {
    super(message);
    this.name = "InvalidClassTransitionError";
  }
}

export class ArchivedClassReadOnlyError extends Error {
  readonly code = "ARCHIVED_CLASS_READ_ONLY" as const;
  constructor(message = "Archived class sessions are read-only and cannot be modified.") {
    super(message);
    this.name = "ArchivedClassReadOnlyError";
  }
}

export class InvalidRequestError extends Error {
  readonly code = "INVALID_REQUEST" as const;
  constructor(message = "Invalid request.") {
    super(message);
    this.name = "InvalidRequestError";
  }
}

export class ClassServiceUnavailableError extends Error {
  readonly code = "CLASS_SERVICE_UNAVAILABLE" as const;
  constructor() {
    super("Class service is temporarily unavailable.");
    this.name = "ClassServiceUnavailableError";
  }
}

export { FacultyAuthError };

async function withClassMutation<T>(
  token: string,
  operation: (tx: FacultyMutationTx, actor: FacultyActor) => Promise<T>,
): Promise<T> {
  try {
    return await withFacultyMutation(token, async (tx, actor) => {
      try {
        return await operation(tx, actor);
      } catch (error) {
        if (
          error instanceof FacultyAuthError ||
          error instanceof ClassNotFoundError ||
          error instanceof ClassChangedError ||
          error instanceof InvalidClassTransitionError ||
          error instanceof ArchivedClassReadOnlyError ||
          error instanceof InvalidRequestError ||
          error instanceof ClassServiceUnavailableError
        ) {
          throw error;
        }
        throw new ClassServiceUnavailableError();
      }
    });
  } catch (error) {
    if (error instanceof FacultyMutationUnavailableError) {
      throw new ClassServiceUnavailableError();
    }
    throw error;
  }
}

export async function createClassSession(
  token: string,
  input: ValidatedCreateClassInput,
): Promise<{ classSession: ClassSessionObject; editToken: string }> {
  return withClassMutation(token, async (tx, actor) => {
    let courseCode = input.courseCode ?? null;
    if (input.courseId) {
      const courses = await tx.execute<{ id: string; code: string; archived_at: Date | null }>(sql`
        SELECT id, code, archived_at FROM courses WHERE id = ${input.courseId}::uuid FOR SHARE
      `);
      const course = courses[0];
      if (!course || course.archived_at) {
        throw new InvalidRequestError("Selected course does not exist or is archived.");
      }
      if (!courseCode) courseCode = course.code;
    }

    const row = await insertClassRow(tx, {
      ...input,
      courseCode,
      createdByFacultyId: actor.id,
    });

    await insertAuditEvent(tx, {
      action: "class_session.created",
      actorFacultyId: actor.id,
      subjectType: "class_session",
      subjectId: row.id,
      changes: {
        title: { after: row.title },
        courseId: { after: row.courseId },
        courseCode: { after: row.courseCode },
        room: { after: row.room },
        startsAt: { after: row.startsAt.toISOString() },
        endsAt: { after: row.endsAt.toISOString() },
        state: { after: "scheduled" },
      },
    });

    return {
      classSession: projectClassSession(row),
      editToken: generateEditToken(row),
    };
  });
}

export async function getClassDetail(
  token: string,
  classId: string,
): Promise<{ classSession: ClassSessionObject; editToken: string }> {
  await requireFacultyRead(token);
  if (!isValidUuid(classId)) {
    throw new InvalidRequestError("Invalid class ID format; must be a valid UUID.");
  }
  let row;
  try {
    row = await getClassById(classId);
  } catch {
    throw new ClassServiceUnavailableError();
  }
  if (!row) throw new ClassNotFoundError("Class session not found.");
  return {
    classSession: projectClassSession(row),
    editToken: generateEditToken(row),
  };
}

export async function listClassSessions(
  token: string,
  query: ValidatedListQuery,
): Promise<{ items: ClassSessionObject[]; nextCursor: string | null }> {
  await requireFacultyRead(token);

  if (query.from && query.to) {
    if (query.to.getTime() <= query.from.getTime()) {
      throw new InvalidRequestError("Calendar end range must follow start range.");
    }
    try {
      const rows = await listClassesInRangeQuery({
        from: query.from,
        to: query.to,
        courseId: query.courseId,
      });
      return { items: rows.map(projectClassSession), nextCursor: null };
    } catch {
      throw new ClassServiceUnavailableError();
    }
  }

  const scope = `${query.state ?? "default"}:${query.courseId ?? "all"}`;
  let cursorData: { startsAt: Date; id: string } | undefined;
  if (query.cursor !== undefined) {
    const decoded = decodeCursor(query.cursor, scope);
    if (!decoded.ok) throw new InvalidRequestError(decoded.error);
    cursorData = { startsAt: decoded.data.startsAt, id: decoded.data.id };
  }

  let rows;
  try {
    rows = await listClassesQuery({
      state: query.state,
      courseId: query.courseId,
      limit: query.limit,
      cursor: cursorData,
    });
  } catch {
    throw new ClassServiceUnavailableError();
  }

  const hasMore = rows.length > query.limit;
  const items = hasMore ? rows.slice(0, query.limit) : rows;
  const nextCursor =
    hasMore && items.length > 0 ? encodeCursor(items[items.length - 1]!, scope) : null;

  return { items: items.map(projectClassSession), nextCursor };
}

export async function updateClassSession(
  token: string,
  classId: string,
  editToken: string,
  input: ValidatedUpdateClassInput,
): Promise<{ classSession: ClassSessionObject; editToken: string }> {
  if (!isValidUuid(classId)) {
    throw new InvalidRequestError("Invalid class ID format; must be a valid UUID.");
  }
  if (!editToken || !editToken.trim()) {
    throw new InvalidRequestError("X-Class-Edit-Token header is required.");
  }

  return withClassMutation(token, async (tx, actor) => {
    const current = await lockClassRow(tx, classId);
    if (!current) throw new ClassNotFoundError("Class session not found.");
    if (current.state === "archived") {
      throw new ArchivedClassReadOnlyError();
    }
    const currentToken = generateEditToken(current);
    if (editToken !== currentToken) {
      throw new ClassChangedError();
    }

    const targetState = input.state ?? current.state;
    if (input.state !== undefined && input.state !== current.state) {
      if ((current.state === "open" || current.state === "closed") && targetState === "scheduled") {
        throw new InvalidClassTransitionError(
          "Cannot revert an open or closed class session back to scheduled.",
        );
      }
      if (current.state === "scheduled" && targetState === "closed") {
        throw new InvalidClassTransitionError(
          "Open attendance for a scheduled class before closing it.",
        );
      }
    }

    const mergedTitle = input.title !== undefined ? input.title : current.title;
    const mergedCode = input.courseCode !== undefined ? input.courseCode : current.courseCode;
    const mergedRoom = input.room !== undefined ? input.room : current.room;
    const mergedStartsAt = input.startsAt !== undefined ? input.startsAt : current.startsAt;
    const mergedEndsAt = input.endsAt !== undefined ? input.endsAt : current.endsAt;
    const mergedOpensAt =
      input.attendanceOpensAt !== undefined ? input.attendanceOpensAt : current.attendanceOpensAt;
    const mergedClosesAt =
      input.attendanceClosesAt !== undefined
        ? input.attendanceClosesAt
        : current.attendanceClosesAt;

    if (mergedEndsAt.getTime() <= mergedStartsAt.getTime()) {
      throw new InvalidRequestError("Class end time must be strictly later than start time.");
    }
    if (mergedClosesAt.getTime() <= mergedOpensAt.getTime()) {
      throw new InvalidRequestError(
        "Attendance close time must be strictly later than attendance open time.",
      );
    }

    const isNoOp =
      mergedTitle === current.title &&
      mergedCode === current.courseCode &&
      mergedRoom === current.room &&
      mergedStartsAt.getTime() === current.startsAt.getTime() &&
      mergedEndsAt.getTime() === current.endsAt.getTime() &&
      mergedOpensAt.getTime() === current.attendanceOpensAt.getTime() &&
      mergedClosesAt.getTime() === current.attendanceClosesAt.getTime() &&
      targetState === current.state;

    if (isNoOp) {
      return { classSession: projectClassSession(current), editToken: currentToken };
    }

    let scannerAccessInvalidated = false;
    if (current.state === "open" && targetState === "closed") {
      const access = await lockClassScannerAccess(tx, classId);
      if (access) {
        await rotateScannerAccessVersion(tx, classId, actor.id);
        scannerAccessInvalidated = true;
      }
      await tx.execute(sql`
        UPDATE scanner_sessions
        SET revoked_at = clock_timestamp()
        WHERE class_session_id = ${classId}::uuid AND faculty_account_id IS NULL AND revoked_at IS NULL
      `);
    }

    const updated = await updateClassRow(tx, classId, {
      title: mergedTitle,
      courseCode: mergedCode,
      room: mergedRoom,
      startsAt: mergedStartsAt,
      endsAt: mergedEndsAt,
      attendanceOpensAt: mergedOpensAt,
      attendanceClosesAt: mergedClosesAt,
      state: targetState,
    });

    const changes: Record<string, unknown> = {};
    if (mergedTitle !== current.title)
      changes.title = { before: current.title, after: mergedTitle };
    if (mergedRoom !== current.room) changes.room = { before: current.room, after: mergedRoom };
    if (mergedCode !== current.courseCode)
      changes.courseCode = { before: current.courseCode, after: mergedCode };
    if (mergedStartsAt.getTime() !== current.startsAt.getTime()) {
      changes.startsAt = {
        before: current.startsAt.toISOString(),
        after: mergedStartsAt.toISOString(),
      };
    }
    if (mergedEndsAt.getTime() !== current.endsAt.getTime()) {
      changes.endsAt = {
        before: current.endsAt.toISOString(),
        after: mergedEndsAt.toISOString(),
      };
    }
    if (targetState !== current.state)
      changes.state = { before: current.state, after: targetState };
    if (scannerAccessInvalidated) changes.scannerAccessInvalidated = true;

    let action = "class_session.updated";
    if (targetState === "open" && current.state !== "open") action = "class_session.opened";
    else if (targetState === "closed" && current.state !== "closed")
      action = "class_session.closed";

    await insertAuditEvent(tx, {
      action,
      actorFacultyId: actor.id,
      subjectType: "class_session",
      subjectId: classId,
      changes,
    });

    return {
      classSession: projectClassSession(updated),
      editToken: generateEditToken(updated),
    };
  });
}

export async function archiveClassSession(
  token: string,
  classId: string,
  editToken: string,
  expectedTitle?: string,
): Promise<{ classSession: ClassSessionObject; editToken: string }> {
  if (!isValidUuid(classId)) {
    throw new InvalidRequestError("Invalid class ID format; must be a valid UUID.");
  }
  if (!editToken || !editToken.trim()) {
    throw new InvalidRequestError("X-Class-Edit-Token header is required.");
  }

  return withClassMutation(token, async (tx, actor) => {
    const current = await lockClassRow(tx, classId);
    if (!current) throw new ClassNotFoundError("Class session not found.");
    if (expectedTitle !== undefined && current.title !== expectedTitle) {
      throw new InvalidRequestError("Type the exact current class title to confirm archiving.");
    }
    if (current.state === "archived") {
      return { classSession: projectClassSession(current), editToken: generateEditToken(current) };
    }
    const currentToken = generateEditToken(current);
    if (editToken !== currentToken) {
      throw new ClassChangedError();
    }

    const access = await lockClassScannerAccess(tx, classId);
    let scannerAccessInvalidated = false;
    if (access) {
      await rotateScannerAccessVersion(tx, classId, actor.id);
      scannerAccessInvalidated = true;
    }
    await tx.execute(sql`
      UPDATE scanner_sessions
      SET revoked_at = clock_timestamp()
      WHERE class_session_id = ${classId}::uuid AND revoked_at IS NULL
    `);

    const archived = await archiveClassRow(tx, classId);
    await insertAuditEvent(tx, {
      action: "class_session.archived",
      actorFacultyId: actor.id,
      subjectType: "class_session",
      subjectId: classId,
      changes: {
        state: { before: current.state, after: "archived" },
        ...(scannerAccessInvalidated ? { scannerAccessInvalidated: true } : {}),
      },
    });

    return { classSession: projectClassSession(archived), editToken: generateEditToken(archived) };
  });
}
