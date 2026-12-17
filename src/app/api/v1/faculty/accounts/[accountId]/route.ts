import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { updateFacultyAccount, UpdateFacultyAccountInput } from "@/lib/server/faculty-auth";
import {
  facultyJson,
  facultyOperationError,
  facultyRequest,
  isUniqueViolation,
} from "@/lib/server/faculty-route";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ accountId: string }> },
) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;

  const { accountId } = await params;
  if (!uuidSchema.safeParse(accountId).success) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid faculty account ID." }, 400);
  }

  const body = await facultyJson(request);
  if (!body.ok) return body.response;

  const input = UpdateFacultyAccountInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: input.error.issues[0]?.message ?? "Check the faculty update fields.",
        fields: input.error.issues.map((issue) => ({
          path: issue.path.join("."),
          code: "INVALID_FIELD",
          message: issue.message,
        })),
      },
      400,
    );
  }

  try {
    const result = await updateFacultyAccount(auth.token, accountId, input.data);
    if ("error" in result) {
      return apiError(
        { code: result.status === 404 ? "NOT_FOUND" : "INVALID_REQUEST", message: result.error },
        result.status,
      );
    }
    return apiSuccess({ account: result });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return apiError(
        {
          code: "STUDENT_IDENTIFIER_CONFLICT",
          message: "Another faculty account already uses that employee ID.",
        },
        409,
      );
    }
    return facultyOperationError(error);
  }
}
