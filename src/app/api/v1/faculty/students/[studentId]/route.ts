import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { isValidUuid } from "@/features/classes/contracts";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { DeleteStudentInput, UpdateStudentInput } from "@/features/students/contracts";
import {
  deleteStudent,
  studentDeletionContext,
  updateStudent,
} from "@/features/students/students.server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ studentId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const auth = await facultyRequest(request);
  if (!auth.ok) return auth.response;
  const { studentId } = await params;
  if (!isValidUuid(studentId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid student link." }, 400);
  }
  try {
    return apiSuccess(await studentDeletionContext(auth.token, studentId));
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const { studentId } = await params;
  if (!isValidUuid(studentId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid student link." }, 400);
  }
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  const input = DeleteStudentInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: "Choose a deletion option, type the student name exactly and type delete.",
      },
      400,
    );
  }
  try {
    return apiSuccess(await deleteStudent(auth.token, studentId, input.data));
  } catch (error) {
    return facultyOperationError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const { studentId } = await params;
  if (!isValidUuid(studentId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid student link." }, 400);
  }
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  const input = UpdateStudentInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: "Check the student fields and provide an edit reason.",
        fields: input.error.issues.map((issue) => ({
          path: issue.path.join("."),
          code: "INVALID_FIELD",
          message: issue.message,
        })),
      },
      400,
    );
  }
  const { reason, editToken, ...student } = input.data;
  try {
    return apiSuccess({
      student: await updateStudent(auth.token, studentId, student, editToken, reason),
    });
  } catch (error) {
    return facultyOperationError(error);
  }
}
