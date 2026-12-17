import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { apiError, type ApiErrorCode, type ApiFieldError } from "@/lib/api/response";
import {
  consumeFacultyApiRequest,
  FacultyApiRateLimitUnavailableError,
  FacultyAuthError,
  FacultyMutationUnavailableError,
  facultySessionCookieName,
} from "./faculty-auth";
import { getFacultyAuthConfig } from "./faculty-auth-config";

export const MAX_JSON_BODY_BYTES = 8192;

export class FacultyOperationError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly status: number,
    message: string,
    public readonly fields?: ApiFieldError[],
  ) {
    super(message);
  }
}

export function isJsonContentType(value: string | null): boolean {
  return value?.split(";", 1)[0]?.trim().toLowerCase() === "application/json";
}

export function getFacultyToken(
  request: NextRequest,
): { ok: true; token: string } | { ok: false; response: NextResponse } {
  let secure: boolean;
  try {
    secure = new URL(getFacultyAuthConfig().NEXT_PUBLIC_APP_URL).protocol === "https:";
  } catch {
    return {
      ok: false,
      response: apiError(
        { code: "FACULTY_AUTH_UNAVAILABLE", message: "Faculty sign-in is not configured." },
        503,
      ),
    };
  }
  const token = request.cookies.get(facultySessionCookieName(secure))?.value;
  if (!token) {
    return {
      ok: false,
      response: apiError({ code: "FACULTY_AUTH_REQUIRED", message: "Sign in to continue." }, 401),
    };
  }
  return { ok: true, token };
}

export function verifyMutationCsrf(
  request: NextRequest,
): { ok: true } | { ok: false; response: NextResponse } {
  try {
    const config = getFacultyAuthConfig();
    const expectedOrigin = new URL(config.NEXT_PUBLIC_APP_URL).origin;
    const origin = request.headers.get("origin");
    const fetchSite = request.headers.get("sec-fetch-site");
    if (origin !== expectedOrigin || (fetchSite && fetchSite !== "same-origin")) {
      return {
        ok: false,
        response: apiError(
          { code: "CSRF_REJECTED", message: "Request origin could not be verified." },
          403,
        ),
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      response: apiError(
        { code: "FACULTY_AUTH_UNAVAILABLE", message: "Faculty sign-in is not configured." },
        503,
      ),
    };
  }
}

export async function enforceFacultyApiRateLimit(token: string): Promise<NextResponse | null> {
  try {
    const result = await consumeFacultyApiRequest(token);
    if (result.allowed) return null;
    return apiError(
      { code: "RATE_LIMITED", message: "Too many faculty requests. Try again shortly." },
      429,
      { "Retry-After": String(result.retryAfterSeconds) },
    );
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function readBoundedJson(
  request: NextRequest,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<{ kind: "valid"; value: unknown } | { kind: "too-large" } | { kind: "invalid" }> {
  let reader;
  try {
    reader = request.body?.getReader();
  } catch {
    return { kind: "invalid" };
  }
  if (!reader) return { kind: "invalid" };

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      let readResult;
      try {
        readResult = await reader.read();
      } catch {
        return { kind: "invalid" };
      }
      const { done, value } = readResult;
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore stream cancellation error
        }
        return { kind: "too-large" };
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore release errors
    }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return {
      kind: "valid",
      value: JSON.parse(new TextDecoder().decode(bytes)),
    };
  } catch {
    return { kind: "invalid" };
  }
}

export async function facultyRequest(request: NextRequest, mutation = false) {
  if (mutation) {
    const csrf = verifyMutationCsrf(request);
    if (!csrf.ok) return csrf;
  }
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth;
  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return { ok: false as const, response: limited };
  return auth;
}

export async function facultyJson(request: NextRequest, maxBytes = MAX_JSON_BODY_BYTES) {
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return {
      ok: false as const,
      response: apiError({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Send a JSON request." }, 415),
    };
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) {
    return {
      ok: false as const,
      response: apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request is too large." }, 413),
    };
  }
  const body = await readBoundedJson(request, maxBytes);
  if (body.kind !== "valid") {
    return {
      ok: false as const,
      response: apiError(
        {
          code: body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
          message: body.kind === "too-large" ? "Request is too large." : "Send valid JSON.",
        },
        body.kind === "too-large" ? 413 : 400,
      ),
    };
  }
  return { ok: true as const, value: body.value };
}

export function facultyOperationError(error: unknown): NextResponse {
  if (error instanceof FacultyOperationError) {
    return apiError(
      {
        code: error.code,
        message: error.message,
        ...(error.fields ? { fields: error.fields } : {}),
      },
      error.status,
    );
  }
  if (error instanceof FacultyAuthError) {
    if (error.code === "FACULTY_AUTH_REQUIRED") {
      return apiError({ code: "FACULTY_AUTH_REQUIRED", message: "Sign in to continue." }, 401);
    }
    if (error.code === "FACULTY_ACCESS_DENIED") {
      return apiError({ code: "FACULTY_ACCESS_DENIED", message: "Access denied." }, 403);
    }
    return apiError(
      { code: "FACULTY_AUTH_UNAVAILABLE", message: "Faculty sign-in is temporarily unavailable." },
      503,
    );
  }
  if (
    error instanceof FacultyMutationUnavailableError ||
    error instanceof FacultyApiRateLimitUnavailableError
  ) {
    return apiError(
      {
        code: "CLASS_SERVICE_UNAVAILABLE",
        message: "The service is temporarily unavailable. Check the saved state before retrying.",
      },
      503,
    );
  }
  return apiError({ code: "INTERNAL_ERROR", message: "An unexpected error occurred." }, 500);
}

export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const item = error as { code?: string; cause?: unknown };
  return item.code === "23505" || (item.cause !== undefined && isUniqueViolation(item.cause));
}

export function methodNotAllowed(allowedMethods: string[]): NextResponse {
  const allowHeader = allowedMethods.join(", ");
  return apiError(
    { code: "METHOD_NOT_ALLOWED", message: `Method not allowed. Allowed methods: ${allowHeader}` },
    405,
    { Allow: allowHeader },
  );
}
