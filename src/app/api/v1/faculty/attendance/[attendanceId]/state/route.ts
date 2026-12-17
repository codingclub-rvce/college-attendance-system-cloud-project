import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import { facultyJson, facultyOperationError, facultyRequest } from "@/lib/server/faculty-route";
import { isValidUuid } from "@/features/classes/contracts";
import { CorrectionInput } from "@/features/attendance/correction-contracts";
import { correctAttendance } from "@/features/attendance/corrections.server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ attendanceId: string }> },
) {
  const auth = await facultyRequest(request, true);
  if (!auth.ok) return auth.response;
  const { attendanceId } = await params;
  if (!isValidUuid(attendanceId)) {
    return apiError({ code: "INVALID_REQUEST", message: "Invalid check-in link." }, 400);
  }
  const body = await facultyJson(request);
  if (!body.ok) return body.response;
  const input = CorrectionInput.safeParse(body.value);
  if (!input.success) {
    return apiError(
      { code: "INVALID_REQUEST", message: "Enter a reason and use the current report." },
      400,
    );
  }
  try {
    return apiSuccess(await correctAttendance(auth.token, attendanceId.toLowerCase(), input.data));
  } catch (error) {
    return facultyOperationError(error);
  }
}
