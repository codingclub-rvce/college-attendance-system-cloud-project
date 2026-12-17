import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { CreateStudentInput, nonemptyParams, StudentQuery } from "@/features/students/contracts";
import { createStudent, listStudents } from "@/features/students/students.server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await facultyRequest(request);
  if (!auth.ok) return auth.response;
  const query = StudentQuery.safeParse(nonemptyParams(request.nextUrl.searchParams));
  if (!query.success) {
    return apiError({ code: "INVALID_REQUEST", message: "Check the student filters." }, 400);
  }
  try {
    return apiSuccess(await listStudents(auth.token, query.data));
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  const input = CreateStudentInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: "Complete the required student fields.",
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
    return apiSuccess({ student: await createStudent(auth.token, input.data) }, 201);
  } catch (error) {
    return facultyOperationError(error);
  }
}
