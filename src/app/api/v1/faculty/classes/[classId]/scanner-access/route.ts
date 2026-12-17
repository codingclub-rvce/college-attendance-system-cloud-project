import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { handleClassError } from "@/features/classes/route-helpers.server";
import { manageClassScannerAccess } from "@/features/scanner-access/scanner-access.server";
import {
  enforceFacultyApiRateLimit,
  getFacultyToken,
  isJsonContentType,
  readBoundedJson,
  verifyMutationCsrf,
} from "@/lib/server/faculty-route";

type RouteContext = { params: Promise<{ classId: string }> };

const postBodySchema = z
  .object({
    password: z.string().trim().min(4).max(64).optional(),
  })
  .strict();

export async function POST(request: NextRequest, { params }: RouteContext) {
  const csrf = verifyMutationCsrf(request);
  if (!csrf.ok) return csrf.response;
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;

  const { classId } = await params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class ID." }, 400);
  }

  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  let customPassword: string | undefined;
  if (isJsonContentType(request.headers.get("content-type"))) {
    const body = await readBoundedJson(request, 1024);
    if (body.kind === "too-large") {
      return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request is too large." }, 413);
    }
    if (body.kind === "valid") {
      const parsed = postBodySchema.safeParse(body.value);
      if (!parsed.success) {
        return apiError(
          {
            code: "INVALID_REQUEST",
            message: "Class password must be 4 to 64 characters.",
          },
          400,
        );
      }
      customPassword = parsed.data.password;
    }
  }

  try {
    return apiSuccess(
      await manageClassScannerAccess(auth.token, classId, "set-password", customPassword),
    );
  } catch (error) {
    return handleClassError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const csrf = verifyMutationCsrf(request);
  if (!csrf.ok) return csrf.response;
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;

  const { classId } = await params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class ID." }, 400);
  }

  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  try {
    return apiSuccess(await manageClassScannerAccess(auth.token, classId, "revoke-sessions"));
  } catch (error) {
    return handleClassError(error);
  }
}
