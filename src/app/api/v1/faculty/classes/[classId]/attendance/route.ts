import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { classAttendance } from "@/features/classes/class-attendance.server";
import { handleClassError } from "@/features/classes/route-helpers.server";
import { enforceFacultyApiRateLimit, getFacultyToken } from "@/lib/server/faculty-route";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const auth = getFacultyToken(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceFacultyApiRateLimit(auth.token);
  if (limited) return limited;

  const { classId } = await params;
  if (!isValidUuid(classId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid class ID." }, 400);
  }
  try {
    const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
    return apiSuccess(await classAttendance(auth.token, classId, cursor));
  } catch (error) {
    return handleClassError(error);
  }
}
