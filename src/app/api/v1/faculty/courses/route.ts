import { NextRequest } from "next/server";
import { apiSuccess } from "@/lib/api/response";
import { CreateCourseInput } from "@/features/courses/contracts";
import { createCourse, listCourses } from "@/features/courses/courses.server";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await facultyRequest(request);
  if (!auth.ok) return auth.response;
  const includeArchived = request.nextUrl.searchParams.get("archived") === "1";
  try {
    return apiSuccess({ courses: await listCourses(auth.token, includeArchived) });
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  try {
    const result = await createCourse(
      auth.token,
      body.value as Parameters<typeof CreateCourseInput.parse>[0],
    );
    return apiSuccess(result, 201);
  } catch (error) {
    return facultyOperationError(error);
  }
}
