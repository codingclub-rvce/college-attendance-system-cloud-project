import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { isJsonContentType, readBoundedJson } from "@/lib/server/faculty-route";
import { scannerCookieName } from "@/features/scanner-access/scanner-access.server";
import { verifyScannerRequest } from "@/features/scanner-access/scanner-request.server";
import { facultySessionCookieName } from "@/lib/server/faculty-auth";
import { AttendanceInput } from "@/features/attendance/contracts";
import { handleAttendance, type ScannerAuthContext } from "@/features/attendance/attendance.server";

function sessionExpired() {
  return apiError(
    {
      code: "SCANNER_SESSION_EXPIRED",
      message: "Your scanner session ended. Sign in again to continue.",
    },
    401,
  );
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const origin = verifyScannerRequest(request);
  if (!origin.ok) return origin.response;

  const { classId } = await params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class link." }, 400);
  }

  const scannerToken = request.cookies.get(scannerCookieName(origin.secure, classId))?.value;
  const facultyToken = request.cookies.get(facultySessionCookieName(origin.secure))?.value;
  const auth: ScannerAuthContext | null = scannerToken
    ? { kind: "scanner", token: scannerToken }
    : facultyToken
      ? { kind: "faculty", token: facultyToken }
      : null;

  if (!auth) return sessionExpired();
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return apiError({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Send a JSON request." }, 415);
  }

  const body = await readBoundedJson(request, 2048);
  if (body.kind === "too-large") {
    return apiError({ code: "PAYLOAD_TOO_LARGE", message: "Request is too large." }, 413);
  }
  const input = AttendanceInput.safeParse(body.kind === "valid" ? body.value : null);
  if (!input.success) {
    return apiError(
      { code: "INVALID_REQUEST", message: "Check the student identifier and try again." },
      400,
    );
  }

  try {
    const result = await handleAttendance(classId, auth, input.data);
    if (result.status === "limited") {
      return apiError(
        { code: "RATE_LIMITED", message: "Too many requests. Wait a moment and try again." },
        429,
        { "Retry-After": String(result.retryAfterSeconds) },
      );
    }
    if (result.status === "session-expired") return sessionExpired();
    if (result.status === "class-closed") {
      return apiError(
        { code: "CLASS_ATTENDANCE_CLOSED", message: "Attendance is closed for this class." },
        409,
      );
    }
    return apiSuccess(result);
  } catch {
    return apiError(
      {
        code: "INTERNAL_ERROR",
        message:
          input.data.action === "record"
            ? "Could not confirm attendance. Retry the check-in to confirm the result."
            : "The student lookup is unavailable. Try again.",
      },
      503,
    );
  }
}
