import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { nonemptyParams, StudentLookup } from "@/features/students/contracts";
import { lookupStudentIdentifiers } from "@/features/students/students.server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await facultyRequest(request);
  if (!auth.ok) return auth.response;
  const input = StudentLookup.safeParse(nonemptyParams(request.nextUrl.searchParams, []));
  if (!input.success) {
    return apiError(
      {
        code: "INVALID_REQUEST",
        message: "Provide the exact Student ID and USN if known to check the saved record.",
      },
      400,
    );
  }
  try {
    return apiSuccess({ students: await lookupStudentIdentifiers(auth.token, input.data) });
  } catch (error) {
    return facultyOperationError(error);
  }
}
