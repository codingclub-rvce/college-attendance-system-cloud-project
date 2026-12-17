import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { UpdateCourseInput } from "@/features/courses/contracts";
import { archiveCourse, getCourseDetail, updateCourse } from "@/features/courses/courses.server";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ courseId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const auth = await facultyRequest(request);
  if (!auth.ok) return auth.response;
  const { courseId } = await params;
  if (!isValidUuid(courseId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid course ID." }, 400);
  }
  try {
    return apiSuccess(await getCourseDetail(auth.token, courseId));
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const { courseId } = await params;
  if (!isValidUuid(courseId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid course ID." }, 400);
  }
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  try {
    return apiSuccess({
      course: await updateCourse(
        auth.token,
        courseId,
        body.value as Parameters<typeof UpdateCourseInput.parse>[0],
      ),
    });
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const { courseId } = await params;
  if (!isValidUuid(courseId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid course ID." }, 400);
  }
  try {
    return apiSuccess(await archiveCourse(auth.token, courseId));
  } catch (error) {
    return facultyOperationError(error);
  }
}
