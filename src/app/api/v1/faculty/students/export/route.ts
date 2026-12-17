import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api/response";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { ExportInput } from "@/features/students/export-contracts";
import { exportStudents } from "@/features/students/export.server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  const input = ExportInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      { code: "INVALID_REQUEST", message: "Choose valid filters and at least one export column." },
      400,
    );
  }
  try {
    return new NextResponse(await exportStudents(auth.token, input.data), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="rvce-students.csv"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return facultyOperationError(error);
  }
}
