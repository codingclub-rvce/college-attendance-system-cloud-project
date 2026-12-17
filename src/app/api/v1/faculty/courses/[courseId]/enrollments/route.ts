import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { EnrollStudentsInput } from "@/features/courses/contracts";
import { enrollStudentsInCourse } from "@/features/courses/courses.server";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";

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
  const body = await facultyJson(request, 65_536);
  if (!body.ok) return body.response;
  try {
    return apiSuccess(
      await enrollStudentsInCourse(
        auth.token,
        courseId,
        body.value as Parameters<typeof EnrollStudentsInput.parse>[0],
      ),
    );
  } catch (error) {
    return facultyOperationError(error);
  }
}
