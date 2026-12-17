import { FacultyWorkspace } from "../faculty-workspace";
import { CloudMappingView } from "@/features/cloud-mapping/cloud-mapping-view";
import {
  getLiveCloudTelemetry,
  getRecentAuditActivity,
} from "@/features/cloud-mapping/telemetry.server";
import { facultyPageSession } from "@/lib/server/faculty-page";

export const dynamic = "force-dynamic";

export default async function FacultyCloudMappingPage() {
  const { token } = await facultyPageSession();
  const [telemetry, recentAudits] = await Promise.all([
    getLiveCloudTelemetry(),
    getRecentAuditActivity(token),
  ]);

  return (
    <FacultyWorkspace title="Cloud Map" section="cloud">
      <CloudMappingView initialTelemetry={telemetry} recentAudits={recentAudits} isFacultyView />
    </FacultyWorkspace>
  );
}
