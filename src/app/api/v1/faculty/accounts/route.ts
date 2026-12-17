import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import {
  createFacultyAccount,
  CreateFacultyAccountInput,
  listFacultyAccounts,
} from "@/lib/server/faculty-auth";
import {
  facultyJson,
  facultyOperationError,
  facultyRequest,
  isUniqueViolation,
} from "@/lib/server/faculty-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await facultyRequest(request);
  if (!auth.ok) return auth.response;
  try {
    return apiSuccess({ accounts: await listFacultyAccounts(auth.token) });
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const body = await facultyJson(request);
  if (!body.ok) return body.response;

  const input = CreateFacultyAccountInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: input.error.issues[0]?.message ?? "Check the faculty account fields.",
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
    const account = await createFacultyAccount(auth.token, input.data);
    return apiSuccess({ account }, 201);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return apiError(
        {
          code: "STUDENT_IDENTIFIER_CONFLICT",
          message: "A faculty account already uses that email or employee ID.",
        },
        409,
      );
    }
    return facultyOperationError(error);
  }
}
