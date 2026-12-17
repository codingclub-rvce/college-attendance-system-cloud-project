import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api/response";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { ReportFilters } from "@/features/reports/contracts";
import { exportAttendance } from "@/features/reports/reports.server";

export async function POST(request: NextRequest) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  const filters = ReportFilters.safeParse(body.value);
  if (!filters.success) {
    return apiError({ code: "INVALID_REQUEST", message: "Check the report filters." }, 400);
  }
  try {
    return new NextResponse(await exportAttendance(auth.token, filters.data), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="rvce-attendance.csv"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return facultyOperationError(error);
  }
}
