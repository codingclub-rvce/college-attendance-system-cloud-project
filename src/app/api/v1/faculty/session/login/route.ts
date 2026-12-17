import { trustedClientIp } from "@/lib/server/trusted-client-ip";
import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { createFacultySession, facultyCookie, FacultyAuthError } from "@/lib/server/faculty-auth";
import { getFacultyAuthConfig } from "@/lib/server/faculty-auth-config";
import { isJsonContentType, readBoundedJson } from "@/lib/server/faculty-route";

const loginSchema = z
  .object({
    email: z.string().trim().email().max(128),
    password: z.string().min(1).max(256),
  })
  .strict();

export async function POST(request: NextRequest) {
  let config: ReturnType<typeof getFacultyAuthConfig>;
  try {
    config = getFacultyAuthConfig();
  } catch {
    return apiError(
      { code: "FACULTY_AUTH_UNAVAILABLE", message: "Faculty sign-in is not configured." },
      503,
    );
  }
  const expectedOrigin = new URL(config.NEXT_PUBLIC_APP_URL).origin;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (
    request.headers.get("origin") !== expectedOrigin ||
    (fetchSite && fetchSite !== "same-origin")
  ) {
    return apiError(
      { code: "CSRF_REJECTED", message: "Request origin could not be verified." },
      403,
    );
  }
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return apiError({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Send a JSON request." }, 415);
  }
  const body = await readBoundedJson(request);
  if (body.kind === "too-large") {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request is too large." }, 413);
  }
  const parsed = loginSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) {
    return apiError(
      { code: "INVALID_REQUEST", message: "Enter your faculty email and password." },
      400,
    );
  }

  try {
    const result = await createFacultySession(
      parsed.data.email,
      parsed.data.password,
      trustedClientIp(request.headers),
    );
    if (result.status === "limited") {
      return apiError(
        { code: "RATE_LIMITED", message: "Too many sign-in attempts. Try again later." },
        429,
        { "Retry-After": "900" },
      );
    }
    if (result.status === "denied") {
      return apiError(
        {
          code: "FACULTY_ACCESS_DENIED",
          message: "Sign-in failed. Check your faculty email and password.",
        },
        401,
      );
    }
    const response = apiSuccess({ signedIn: true });
    response.headers.set(
      "Set-Cookie",
      facultyCookie(result.token, new URL(config.NEXT_PUBLIC_APP_URL).protocol === "https:"),
    );
    return response;
  } catch (error) {
    const unavailable =
      error instanceof FacultyAuthError && error.code === "FACULTY_AUTH_UNAVAILABLE";
    return apiError(
      {
        code: "FACULTY_AUTH_UNAVAILABLE",
        message: unavailable
          ? "Sign-in is temporarily unavailable. Try again."
          : "Faculty sign-in is not configured.",
      },
      503,
    );
  }
}
