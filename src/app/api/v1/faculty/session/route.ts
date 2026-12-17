import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import {
  FacultyAuthError,
  facultySessionCookieName,
  readFacultySession,
} from "@/lib/server/faculty-auth";
import { getFacultyAuthConfig } from "@/lib/server/faculty-auth-config";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  let secure: boolean;
  try {
    secure = new URL(getFacultyAuthConfig().NEXT_PUBLIC_APP_URL).protocol === "https:";
  } catch {
    return apiError(
      { code: "FACULTY_AUTH_UNAVAILABLE", message: "Faculty sign-in is not configured." },
      503,
    );
  }
  const token = request.cookies.get(facultySessionCookieName(secure))?.value;
  if (!token) {
    return apiError({ code: "FACULTY_AUTH_REQUIRED", message: "Sign in to continue." }, 401);
  }
  try {
    const session = await readFacultySession(token);
    if (!session) {
      return apiError({ code: "FACULTY_AUTH_REQUIRED", message: "Sign in to continue." }, 401);
    }
    return apiSuccess(session);
  } catch (error) {
    if (error instanceof FacultyAuthError && error.code === "FACULTY_AUTH_UNAVAILABLE") {
      return apiError(
        { code: "FACULTY_AUTH_UNAVAILABLE", message: "Sign-in status is temporarily unavailable." },
        503,
      );
    }
    return apiError(
      { code: "FACULTY_AUTH_UNAVAILABLE", message: "Sign-in status is temporarily unavailable." },
      503,
    );
  }
}
