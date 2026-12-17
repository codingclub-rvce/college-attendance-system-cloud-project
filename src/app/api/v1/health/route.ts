import { testDbConnection } from "@/lib/server/db";
import { apiError, apiSuccess } from "@/lib/api/response";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await testDbConnection()))
    return apiError({ code: "INTERNAL_ERROR", message: "Database unavailable." }, 503);
  return apiSuccess({
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "college-attendance-system",
  });
}
