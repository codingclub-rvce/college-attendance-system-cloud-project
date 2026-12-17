import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { validateCreateClassInput, validateListQuery } from "@/features/classes/contracts";
import { createClassSession, listClassSessions } from "@/features/classes/classes.server";
import { handleClassError, MAX_CLASS_BODY_BYTES } from "@/features/classes/route-helpers.server";
import {
  enforceFacultyApiRateLimit,
  getFacultyToken,
  isJsonContentType,
  methodNotAllowed,
  readBoundedJson,
  verifyMutationCsrf,
} from "@/lib/server/faculty-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  const queryRes = validateListQuery(request.nextUrl.searchParams);
  if (!queryRes.ok) {
    return apiError({ code: "INVALID_REQUEST", message: queryRes.error }, 400);
  }

  try {
    return apiSuccess(await listClassSessions(auth.token, queryRes.query));
  } catch (error) {
    return handleClassError(error);
  }
}

export async function POST(request: NextRequest) {
  const csrf = verifyMutationCsrf(request);
  if (!csrf.ok) return csrf.response;
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  if (!isJsonContentType(request.headers.get("content-type"))) {
    return apiError(
      { code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json." },
      415,
    );
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_CLASS_BODY_BYTES) {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }, 413);
  }
  const body = await readBoundedJson(request, MAX_CLASS_BODY_BYTES);
  if (body.kind === "too-large") {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }, 413);
  }
  if (body.kind === "invalid") {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid JSON in request body." }, 400);
  }

  const inputRes = validateCreateClassInput(body.value);
  if (!inputRes.ok) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: inputRes.error,
        fields: inputRes.fieldErrors,
      },
      400,
    );
  }

  try {
    const result = await createClassSession(auth.token, inputRes.data);
    const response = apiSuccess(result, 201);
    response.headers.set("Location", `/api/v1/faculty/classes/${result.classSession.id}`);
    return response;
  } catch (error) {
    return handleClassError(error);
  }
}

export async function PUT() {
  return methodNotAllowed(["GET", "POST"]);
}

export async function PATCH() {
  return methodNotAllowed(["GET", "POST"]);
}

export async function DELETE() {
  return methodNotAllowed(["GET", "POST"]);
}
