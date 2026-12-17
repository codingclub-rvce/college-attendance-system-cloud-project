import { FacultyWorkspace } from "../faculty-workspace";
import { FacultyLoading } from "../faculty-feedback";

export default function LoadingCloudMapping() {
  return (
    <FacultyWorkspace title="Cloud Map" section="cloud" loading>
      <FacultyLoading
        message="Loading Cloud Computing syllabus map & live telemetry…"
        shape="cards"
      />
    </FacultyWorkspace>
  );
}
