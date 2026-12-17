import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "INVALID_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "RATE_LIMITED"
  | "FACULTY_AUTH_REQUIRED"
  | "FACULTY_ACCESS_DENIED"
  | "FACULTY_AUTH_UNAVAILABLE"
  | "CSRF_REJECTED"
  | "VERIFICATION_UNAVAILABLE"
  | "CLASS_NOT_FOUND"
  | "CLASS_CHANGED"
  | "INVALID_CLASS_TRANSITION"
  | "ARCHIVED_CLASS_READ_ONLY"
  | "COURSE_NOT_FOUND"
  | "SCANNER_SESSION_EXPIRED"
  | "CLASS_ATTENDANCE_CLOSED"
  | "ATTENDANCE_CHANGED"
  | "CLASS_SERVICE_UNAVAILABLE"
  | "STUDENT_IDENTIFIER_CONFLICT"
  | "STUDENT_CHANGED"
  | "STUDENT_SERVICE_UNAVAILABLE"
  | "STUDENT_ARCHIVED"
  | "IMPORT_CHANGED"
  | "EXPORT_TOO_LARGE"
  | "INTERNAL_ERROR";

export interface ApiFieldError {
  path: string;
  code: string;
  message?: string;
}

export interface ApiErrorPayload {
  code: ApiErrorCode;
  message: string;
  fields?: ApiFieldError[];
}

export interface ApiResponseSuccess<T> {
  data: T;
  requestId: string;
}

export interface ApiResponseError {
  error: ApiErrorPayload;
  requestId: string;
}

export function generateRequestId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
  "Content-Type": "application/json",
};

export function apiSuccess<T>(data: T, status: number = 200): NextResponse<ApiResponseSuccess<T>> {
  const reqId = generateRequestId();
  return NextResponse.json(
    {
      data,
      requestId: reqId,
    },
    {
      status,
      headers: {
        ...NO_STORE_HEADERS,
        "x-request-id": reqId,
      },
    },
  );
}

export function apiError(
  payload: ApiErrorPayload,
  status: number,
  extraHeaders?: Record<string, string>,
): NextResponse<ApiResponseError> {
  const reqId = generateRequestId();
  return NextResponse.json(
    {
      error: payload,
      requestId: reqId,
    },
    {
      status,
      headers: {
        ...NO_STORE_HEADERS,
        ...(extraHeaders || {}),
        "x-request-id": reqId,
      },
    },
  );
}
