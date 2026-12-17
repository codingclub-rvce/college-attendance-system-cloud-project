import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import {
  changeOwnPassword,
  ChangeOwnPasswordInput,
  facultyCookie,
} from "@/lib/server/faculty-auth";
import { getFacultyAuthConfig } from "@/lib/server/faculty-auth-config";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;

  const body = await facultyJson(request);
  if (!body.ok) return body.response;

  const input = ChangeOwnPasswordInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: input.error.issues[0]?.message ?? "Check the password fields.",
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
    const result = await changeOwnPassword(
      auth.token,
      input.data.currentPassword,
      input.data.newPassword,
    );
    if (result.status === "wrong-current-password") {
      return apiError(
        { code: "FACULTY_ACCESS_DENIED", message: "Current password is incorrect." },
        401,
      );
    }
    const secure = new URL(getFacultyAuthConfig().NEXT_PUBLIC_APP_URL).protocol === "https:";
    const response = apiSuccess({ passwordUpdated: true });
    response.headers.set("Set-Cookie", facultyCookie(result.newToken, secure));
    return response;
  } catch (error) {
    return facultyOperationError(error);
  }
}
