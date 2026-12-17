import { apiError, apiSuccess } from "@/lib/api/response";
import { getModelMeta } from "@/features/student-id-ocr/model-files";

export const runtime = "nodejs";

/** Describes the recogniser model so a phone can download and run it locally. */
export async function GET() {
  if (process.env.STUDENT_ID_OCR_ENABLED !== "true") {
    return apiError({ code: "NOT_FOUND", message: "Student ID recognition is not enabled." }, 404);
  }
  try {
    return apiSuccess(await getModelMeta());
  } catch {
    return apiError({ code: "INTERNAL_ERROR", message: "The model has not been fetched." }, 503);
  }
}
