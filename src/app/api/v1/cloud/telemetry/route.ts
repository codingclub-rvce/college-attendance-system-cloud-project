import { apiError, apiSuccess } from "@/lib/api/response";
import { getLiveCloudTelemetry } from "@/features/cloud-mapping/telemetry.server";

export const dynamic = "force-dynamic";

export async function GET() {
  const telemetry = await getLiveCloudTelemetry();
  if (telemetry.dbStatus !== "connected") {
    return apiError(
      { code: "INTERNAL_ERROR", message: "Database telemetry is currently unavailable." },
      503,
    );
  }
  return apiSuccess(telemetry);
}
