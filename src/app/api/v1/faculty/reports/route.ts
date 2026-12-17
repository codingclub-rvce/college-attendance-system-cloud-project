import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { parseReportQuery } from "@/features/reports/contracts";
import { attendanceReport } from "@/features/reports/reports.server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await facultyRequest(request);
  if (!auth.ok) return auth.response;
  const query = parseReportQuery(request.nextUrl.searchParams);
  if (!query.success) {
    return apiError({ code: "INVALID_REQUEST", message: "Check the report filters." }, 400);
  }
  try {
    return apiSuccess(await attendanceReport(auth.token, query.data));
  } catch (error) {
    return facultyOperationError(error);
  }
}
