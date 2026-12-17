import { ApiFieldError } from "@/lib/api/response";

export type ClassState = "scheduled" | "open" | "closed" | "archived";

export interface ClassSessionObject {
  id: string;
  courseId: string | null;
  title: string;
  courseCode: string | null;
  room: string | null;
  startsAt: string;
  endsAt: string;
  attendanceOpensAt: string;
  attendanceClosesAt: string;
  state: ClassState;
  presentCount?: number;
  enrolledCount?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ValidatedCreateClassInput {
  courseId?: string | null;
  title: string;
  courseCode?: string | null;
  room?: string | null;
  startsAt: Date;
  endsAt: Date;
  attendanceOpensAt: Date;
  attendanceClosesAt: Date;
}

export interface ValidatedUpdateClassInput {
  title?: string;
  courseCode?: string | null;
  room?: string | null;
  startsAt?: Date;
  endsAt?: Date;
  attendanceOpensAt?: Date;
  attendanceClosesAt?: Date;
  state?: "scheduled" | "open" | "closed";
}

export interface ValidatedListQuery {
  state?: ClassState;
  courseId?: string;
  from?: Date;
  to?: Date;
  limit: number;
  cursor?: string;
}

export interface DecodedCursor {
  startsAt: Date;
  id: string;
  scope: string;
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_CURSOR_LENGTH = 512;

export function isValidUuid(id: unknown): id is string {
  return typeof id === "string" && UUID_REGEX.test(id);
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function fromBase64Url(str: string): string {
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function parseRfc3339Instant(
  value: unknown,
  fieldName: string = "timestamp",
):
  | { ok: true; date: Date; iso: string }
  | { ok: false; error: string; fieldErrors: ApiFieldError[] } {
  if (typeof value !== "string" || !value.trim()) {
    return {
      ok: false,
      error: `${fieldName} must be a valid RFC 3339 timestamp string with explicit timezone offset.`,
      fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
    };
  }

  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/i,
  );
  if (!match) {
    return {
      ok: false,
      error: `${fieldName} must be a calendar-valid RFC 3339 instant with an explicit UTC offset.`,
      fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
    };
  }

  const year = parseInt(match[1]!, 10);
  const month = parseInt(match[2]!, 10);
  const day = parseInt(match[3]!, 10);
  const hour = parseInt(match[4]!, 10);
  const minute = parseInt(match[5]!, 10);
  const second = parseInt(match[6]!, 10);
  const offsetStr = match[8]!;

  if (month < 1 || month > 12) {
    return {
      ok: false,
      error: `${fieldName} has an invalid month (${month}).`,
      fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
    };
  }

  const daysInMonth = [0, 31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > daysInMonth[month]!) {
    return {
      ok: false,
      error: `${fieldName} specifies an impossible calendar day (${day}).`,
      fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
    };
  }

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 60) {
    return {
      ok: false,
      error: `${fieldName} has invalid time components.`,
      fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
    };
  }

  if (offsetStr.toUpperCase() !== "Z") {
    const offMatch = offsetStr.match(/^([+-])(\d{2}):(\d{2})$/);
    if (!offMatch) {
      return {
        ok: false,
        error: `${fieldName} has an invalid timezone offset format.`,
        fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
      };
    }
    const offHour = parseInt(offMatch[2]!, 10);
    const offMin = parseInt(offMatch[3]!, 10);
    if (offHour > 23 || offMin > 59) {
      return {
        ok: false,
        error: `${fieldName} has an out-of-range timezone offset.`,
        fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
      };
    }
  }

  const date = new Date(value);
  if (isNaN(date.getTime())) {
    return {
      ok: false,
      error: `${fieldName} is not a valid date.`,
      fieldErrors: [{ path: fieldName, code: "INVALID_TIMESTAMP" }],
    };
  }

  return { ok: true, date, iso: date.toISOString() };
}

export function validateClassTitle(
  value: unknown,
): { ok: true; title: string } | { ok: false; error: string; fieldErrors: ApiFieldError[] } {
  if (typeof value !== "string") {
    return {
      ok: false,
      error: "Class title must be a string.",
      fieldErrors: [{ path: "title", code: "INVALID_TYPE" }],
    };
  }
  if (/[\u0000-\u001F\u007F-\u009F]/.test(value)) {
    return {
      ok: false,
      error: "Class title cannot contain control characters.",
      fieldErrors: [{ path: "title", code: "CONTAINS_CONTROL_CHARACTERS" }],
    };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: "Class title cannot be empty.",
      fieldErrors: [{ path: "title", code: "REQUIRED_NONEMPTY" }],
    };
  }
  if (trimmed.length > 160) {
    return {
      ok: false,
      error: "Class title cannot exceed 160 characters.",
      fieldErrors: [{ path: "title", code: "MAX_LENGTH_EXCEEDED" }],
    };
  }
  return { ok: true, title: trimmed };
}

function validateOptionalShortText(
  value: unknown,
  field: string,
  max: number,
  uppercase = false,
): { ok: true; value: string | null } | { ok: false; error: string; fieldErrors: ApiFieldError[] } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string") {
    return {
      ok: false,
      error: `${field} must be a string.`,
      fieldErrors: [{ path: field, code: "INVALID_TYPE" }],
    };
  }
  if (/[\u0000-\u001F\u007F-\u009F]/.test(value)) {
    return {
      ok: false,
      error: `${field} cannot contain control characters.`,
      fieldErrors: [{ path: field, code: "CONTAINS_CONTROL_CHARACTERS" }],
    };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.length > max) {
    return {
      ok: false,
      error: `${field} cannot exceed ${max} characters.`,
      fieldErrors: [{ path: field, code: "MAX_LENGTH_EXCEEDED" }],
    };
  }
  return { ok: true, value: uppercase ? trimmed.toUpperCase() : trimmed };
}

export function validateCreateClassInput(
  raw: unknown,
):
  | { ok: true; data: ValidatedCreateClassInput }
  | { ok: false; error: string; fieldErrors?: ApiFieldError[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const record = raw as Record<string, unknown>;
  const allowedKeys = new Set([
    "courseId",
    "title",
    "courseCode",
    "room",
    "startsAt",
    "endsAt",
    "attendanceOpensAt",
    "attendanceClosesAt",
  ]);
  for (const key of Object.keys(record)) {
    if (!allowedKeys.has(key)) {
      return {
        ok: false,
        error: `Unknown field '${key}' is not allowed.`,
        fieldErrors: [{ path: key, code: "UNKNOWN_FIELD" }],
      };
    }
  }

  for (const key of ["title", "startsAt", "endsAt"] as const) {
    if (record[key] === undefined || record[key] === null) {
      return {
        ok: false,
        error: `Field '${key}' is required.`,
        fieldErrors: [{ path: key, code: "REQUIRED_FIELD_MISSING" }],
      };
    }
  }

  let courseId: string | null = null;
  if (record.courseId !== undefined && record.courseId !== null && record.courseId !== "") {
    if (!isValidUuid(record.courseId)) {
      return {
        ok: false,
        error: "Invalid course ID.",
        fieldErrors: [{ path: "courseId", code: "INVALID_UUID" }],
      };
    }
    courseId = record.courseId;
  }

  const titleRes = validateClassTitle(record.title);
  if (!titleRes.ok) return titleRes;

  const codeRes = validateOptionalShortText(record.courseCode, "courseCode", 32, true);
  if (!codeRes.ok) return codeRes;

  const roomRes = validateOptionalShortText(record.room, "room", 64);
  if (!roomRes.ok) return roomRes;

  const startsRes = parseRfc3339Instant(record.startsAt, "startsAt");
  if (!startsRes.ok) return startsRes;

  const endsRes = parseRfc3339Instant(record.endsAt, "endsAt");
  if (!endsRes.ok) return endsRes;

  if (endsRes.date.getTime() <= startsRes.date.getTime()) {
    return {
      ok: false,
      error: "Class end time must be later than start time.",
      fieldErrors: [{ path: "endsAt", code: "SCHEDULE_ORDER_INVALID" }],
    };
  }

  let attendanceOpensAt: Date;
  if (
    record.attendanceOpensAt !== undefined &&
    record.attendanceOpensAt !== null &&
    record.attendanceOpensAt !== ""
  ) {
    const opensRes = parseRfc3339Instant(record.attendanceOpensAt, "attendanceOpensAt");
    if (!opensRes.ok) return opensRes;
    attendanceOpensAt = opensRes.date;
  } else {
    attendanceOpensAt = new Date(startsRes.date.getTime() - 10 * 60_000);
  }

  let attendanceClosesAt: Date;
  if (
    record.attendanceClosesAt !== undefined &&
    record.attendanceClosesAt !== null &&
    record.attendanceClosesAt !== ""
  ) {
    const closesRes = parseRfc3339Instant(record.attendanceClosesAt, "attendanceClosesAt");
    if (!closesRes.ok) return closesRes;
    attendanceClosesAt = closesRes.date;
  } else {
    attendanceClosesAt = new Date(endsRes.date.getTime() + 15 * 60_000);
  }

  if (attendanceClosesAt.getTime() <= attendanceOpensAt.getTime()) {
    return {
      ok: false,
      error: "Attendance close time must be later than attendance open time.",
      fieldErrors: [{ path: "attendanceClosesAt", code: "WINDOW_ORDER_INVALID" }],
    };
  }

  return {
    ok: true,
    data: {
      courseId,
      title: titleRes.title,
      courseCode: codeRes.value,
      room: roomRes.value,
      startsAt: startsRes.date,
      endsAt: endsRes.date,
      attendanceOpensAt,
      attendanceClosesAt,
    },
  };
}

export function validateUpdateClassInput(
  raw: unknown,
):
  | { ok: true; data: ValidatedUpdateClassInput }
  | { ok: false; error: string; fieldErrors?: ApiFieldError[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const record = raw as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 0) {
    return { ok: false, error: "PATCH body cannot be empty." };
  }
  const allowedKeys = new Set([
    "title",
    "courseCode",
    "room",
    "startsAt",
    "endsAt",
    "attendanceOpensAt",
    "attendanceClosesAt",
    "state",
  ]);
  for (const key of keys) {
    if (!allowedKeys.has(key)) {
      return {
        ok: false,
        error: `Unknown field '${key}' is not allowed.`,
        fieldErrors: [{ path: key, code: "UNKNOWN_FIELD" }],
      };
    }
    if (
      key !== "courseCode" &&
      key !== "room" &&
      (record[key] === null || record[key] === undefined)
    ) {
      return {
        ok: false,
        error: `Field '${key}' cannot be null.`,
        fieldErrors: [{ path: key, code: "NULL_NOT_ALLOWED" }],
      };
    }
  }

  const result: ValidatedUpdateClassInput = {};

  if ("title" in record) {
    const res = validateClassTitle(record.title);
    if (!res.ok) return res;
    result.title = res.title;
  }
  if ("courseCode" in record) {
    const res = validateOptionalShortText(record.courseCode, "courseCode", 32, true);
    if (!res.ok) return res;
    result.courseCode = res.value;
  }
  if ("room" in record) {
    const res = validateOptionalShortText(record.room, "room", 64);
    if (!res.ok) return res;
    result.room = res.value;
  }
  if ("startsAt" in record) {
    const res = parseRfc3339Instant(record.startsAt, "startsAt");
    if (!res.ok) return res;
    result.startsAt = res.date;
  }
  if ("endsAt" in record) {
    const res = parseRfc3339Instant(record.endsAt, "endsAt");
    if (!res.ok) return res;
    result.endsAt = res.date;
  }
  if ("attendanceOpensAt" in record) {
    const res = parseRfc3339Instant(record.attendanceOpensAt, "attendanceOpensAt");
    if (!res.ok) return res;
    result.attendanceOpensAt = res.date;
  }
  if ("attendanceClosesAt" in record) {
    const res = parseRfc3339Instant(record.attendanceClosesAt, "attendanceClosesAt");
    if (!res.ok) return res;
    result.attendanceClosesAt = res.date;
  }
  if ("state" in record) {
    const stateVal = record.state;
    if (typeof stateVal !== "string") {
      return {
        ok: false,
        error: "state must be a string.",
        fieldErrors: [{ path: "state", code: "INVALID_TYPE" }],
      };
    }
    if (stateVal === "archived") {
      return {
        ok: false,
        error: "Use DELETE to archive a class session.",
        fieldErrors: [{ path: "state", code: "USE_DELETE_FOR_ARCHIVE" }],
      };
    }
    if (stateVal !== "scheduled" && stateVal !== "open" && stateVal !== "closed") {
      return {
        ok: false,
        error: `Unsupported state '${stateVal}'.`,
        fieldErrors: [{ path: "state", code: "INVALID_STATE" }],
      };
    }
    result.state = stateVal;
  }

  return { ok: true, data: result };
}

export function validateListQuery(
  searchParams: URLSearchParams,
): { ok: true; query: ValidatedListQuery } | { ok: false; error: string } {
  const allowedParams = new Set(["state", "courseId", "from", "to", "limit", "cursor"]);
  for (const key of Array.from(searchParams.keys())) {
    if (!allowedParams.has(key)) {
      return { ok: false, error: `Unknown query parameter '${key}' is not allowed.` };
    }
    if (searchParams.getAll(key).length !== 1) {
      return { ok: false, error: `Query parameter '${key}' may only be provided once.` };
    }
  }

  let state: ClassState | undefined;
  const rawState = searchParams.get("state");
  if (rawState !== null) {
    if (
      rawState !== "scheduled" &&
      rawState !== "open" &&
      rawState !== "closed" &&
      rawState !== "archived"
    ) {
      return { ok: false, error: `Invalid state '${rawState}'.` };
    }
    state = rawState;
  }

  let courseId: string | undefined;
  const rawCourseId = searchParams.get("courseId");
  if (rawCourseId !== null && rawCourseId !== "") {
    if (!isValidUuid(rawCourseId)) return { ok: false, error: "Invalid courseId." };
    courseId = rawCourseId;
  }

  let from: Date | undefined;
  const rawFrom = searchParams.get("from");
  if (rawFrom !== null && rawFrom !== "") {
    const parsed = parseRfc3339Instant(rawFrom, "from");
    if (!parsed.ok) return { ok: false, error: parsed.error };
    from = parsed.date;
  }

  let to: Date | undefined;
  const rawTo = searchParams.get("to");
  if (rawTo !== null && rawTo !== "") {
    const parsed = parseRfc3339Instant(rawTo, "to");
    if (!parsed.ok) return { ok: false, error: parsed.error };
    to = parsed.date;
  }

  let limit = 25;
  const rawLimit = searchParams.get("limit");
  if (rawLimit !== null) {
    if (!/^\d+$/.test(rawLimit)) {
      return { ok: false, error: "limit must be an integer between 1 and 200." };
    }
    const parsed = parseInt(rawLimit, 10);
    if (parsed < 1 || parsed > 200) {
      return { ok: false, error: "limit must be an integer between 1 and 200." };
    }
    limit = parsed;
  }

  const cursor = searchParams.get("cursor") ?? undefined;
  return { ok: true, query: { state, courseId, from, to, limit, cursor } };
}

export function projectClassSession(row: {
  id: string;
  courseId: string | null;
  title: string;
  courseCode: string | null;
  room: string | null;
  startsAt: Date;
  endsAt: Date;
  attendanceOpensAt: Date;
  attendanceClosesAt: Date;
  state: string;
  presentCount?: number;
  enrolledCount?: number | null;
  createdAt: Date;
  updatedAt: Date;
}): ClassSessionObject {
  return {
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    courseCode: row.courseCode,
    room: row.room,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    attendanceOpensAt: row.attendanceOpensAt.toISOString(),
    attendanceClosesAt: row.attendanceClosesAt.toISOString(),
    state: row.state as ClassState,
    ...(row.presentCount !== undefined ? { presentCount: row.presentCount } : {}),
    ...(row.enrolledCount !== undefined ? { enrolledCount: row.enrolledCount } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function encodeCursor(item: { startsAt: Date; id: string }, scope: string): string {
  const payload = { v: 1, s: item.startsAt.toISOString(), id: item.id, scope };
  return toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}

export function decodeCursor(
  cursor: string,
  expectedScope: string,
): { ok: true; data: DecodedCursor } | { ok: false; error: string } {
  try {
    if (!cursor || cursor.length > MAX_CURSOR_LENGTH) {
      return { ok: false, error: "Cursor is empty or exceeds the maximum length." };
    }
    const json = fromBase64Url(cursor);
    if (!json || toBase64Url(new TextEncoder().encode(json)) !== cursor) {
      return { ok: false, error: "Invalid cursor encoding." };
    }
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (parsed.v !== 1 || typeof parsed.s !== "string" || typeof parsed.id !== "string") {
      return { ok: false, error: "Malformed cursor payload." };
    }
    if (!isValidUuid(parsed.id) || parsed.scope !== expectedScope) {
      return { ok: false, error: "Cursor does not match the current filter." };
    }
    const instantRes = parseRfc3339Instant(parsed.s, "cursor.startsAt");
    if (!instantRes.ok) return { ok: false, error: "Malformed cursor timestamp." };
    return {
      ok: true,
      data: { startsAt: instantRes.date, id: parsed.id, scope: String(parsed.scope) },
    };
  } catch {
    return { ok: false, error: "Invalid cursor token." };
  }
}
