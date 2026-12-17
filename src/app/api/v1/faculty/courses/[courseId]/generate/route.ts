import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { regenerateCourseSessions } from "@/features/courses/courses.server";
import { facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ courseId: string }> },
) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const { courseId } = await params;
  if (!isValidUuid(courseId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid course ID." }, 400);
  }
  try {
    return apiSuccess(await regenerateCourseSessions(auth.token, courseId));
  } catch (error) {
    return facultyOperationError(error);
  }
}
