import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import {
  clearedFacultyCookie,
  facultySessionCookieName,
  revokeFacultySession,
} from "@/lib/server/faculty-auth";
import { getFacultyAuthConfig } from "@/lib/server/faculty-auth-config";

export async function POST(request: NextRequest) {
  try {
    const expectedOrigin = new URL(getFacultyAuthConfig().NEXT_PUBLIC_APP_URL).origin;
    if (
      request.headers.get("origin") !== expectedOrigin ||
      (request.headers.get("sec-fetch-site") &&
        request.headers.get("sec-fetch-site") !== "same-origin")
    ) {
      return apiError(
        { code: "CSRF_REJECTED", message: "Request origin could not be verified." },
        403,
      );
    }
    const secure = new URL(getFacultyAuthConfig().NEXT_PUBLIC_APP_URL).protocol === "https:";
    const token = request.cookies.get(facultySessionCookieName(secure))?.value;
    if (token) await revokeFacultySession(token);
    const response = apiSuccess({ signedOut: true });
    response.headers.set("Set-Cookie", clearedFacultyCookie(secure));
    return response;
  } catch {
    return apiError(
      {
        code: "FACULTY_AUTH_UNAVAILABLE",
        message: "Sign-out is temporarily unavailable. Try again.",
      },
      503,
    );
  }
}
