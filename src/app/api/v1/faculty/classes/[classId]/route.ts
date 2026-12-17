import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid, validateUpdateClassInput } from "@/features/classes/contracts";
import {
  archiveClassSession,
  getClassDetail,
  updateClassSession,
} from "@/features/classes/classes.server";
import { DeleteClassInput } from "@/features/classes/delete-class-input";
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

type RouteContext = { params: Promise<{ classId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  const { classId } = await context.params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class ID format." }, 400);
  }
  try {
    return apiSuccess(await getClassDetail(auth.token, classId));
  } catch (error) {
    return handleClassError(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const csrf = verifyMutationCsrf(request);
  if (!csrf.ok) return csrf.response;
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  const { classId } = await context.params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class ID format." }, 400);
  }
  const editToken = request.headers.get("x-class-edit-token");
  if (!editToken || !editToken.trim()) {
    return apiError(
      { code: "INVALID_REQUEST", message: "X-Class-Edit-Token header is required." },
      400,
    );
  }
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return apiError(
      { code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json." },
      415,
    );
  }
  const body = await readBoundedJson(request, MAX_CLASS_BODY_BYTES);
  if (body.kind === "too-large") {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }, 413);
  }
  if (body.kind === "invalid") {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid JSON in request body." }, 400);
  }

  const inputRes = validateUpdateClassInput(body.value);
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
    return apiSuccess(await updateClassSession(auth.token, classId, editToken, inputRes.data));
  } catch (error) {
    return handleClassError(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const csrf = verifyMutationCsrf(request);
  if (!csrf.ok) return csrf.response;
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  const { classId } = await context.params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class ID format." }, 400);
  }
  const editToken = request.headers.get("x-class-edit-token");
  if (!editToken || !editToken.trim()) {
    return apiError(
      { code: "INVALID_REQUEST", message: "X-Class-Edit-Token header is required." },
      400,
    );
  }
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return apiError(
      { code: "UNSUPPORTED_MEDIA_TYPE", message: "Send the class title and delete confirmation." },
      415,
    );
  }
  const body = await readBoundedJson(request, MAX_CLASS_BODY_BYTES);
  if (body.kind === "too-large") {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }, 413);
  }
  const confirmation = DeleteClassInput.safeParse(body.kind === "valid" ? body.value : null);
  if (!confirmation.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: "Type the exact class title and then delete to confirm.",
      },
      400,
    );
  }

  try {
    return apiSuccess(
      await archiveClassSession(auth.token, classId, editToken, confirmation.data.title),
    );
  } catch (error) {
    return handleClassError(error);
  }
}

export async function POST() {
  return methodNotAllowed(["GET", "PATCH", "DELETE"]);
}

export async function PUT() {
  return methodNotAllowed(["GET", "PATCH", "DELETE"]);
}
