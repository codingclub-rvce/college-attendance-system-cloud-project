import "server-only";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/response";
import { FacultyAuthError } from "@/lib/server/faculty-auth";
import {
  ArchivedClassReadOnlyError,
  ClassChangedError,
  ClassNotFoundError,
  ClassServiceUnavailableError,
  InvalidClassTransitionError,
  InvalidRequestError,
} from "./classes.server";
import { facultyOperationError } from "@/lib/server/faculty-route";

export const MAX_CLASS_BODY_BYTES = 4096;

export function handleClassError(error: unknown): NextResponse {
  if (error instanceof FacultyAuthError) return facultyOperationError(error);
  if (error instanceof ClassNotFoundError) {
    return apiError({ code: "CLASS_NOT_FOUND", message: error.message }, 404);
  }
  if (error instanceof ClassChangedError) {
    return apiError({ code: "CLASS_CHANGED", message: error.message }, 409);
  }
  if (error instanceof InvalidClassTransitionError) {
    return apiError({ code: "INVALID_CLASS_TRANSITION", message: error.message }, 409);
  }
  if (error instanceof ArchivedClassReadOnlyError) {
    return apiError({ code: "ARCHIVED_CLASS_READ_ONLY", message: error.message }, 409);
  }
  if (error instanceof InvalidRequestError) {
    return apiError({ code: "INVALID_REQUEST", message: error.message }, 400);
  }
  if (error instanceof ClassServiceUnavailableError) {
    return apiError({ code: "CLASS_SERVICE_UNAVAILABLE", message: error.message }, 503);
  }
  return facultyOperationError(error);
}
