import { FacultyWorkspace } from "../faculty-workspace";
import { FacultyLoading } from "../faculty-feedback";

export default function LoadingSettings() {
  return (
    <FacultyWorkspace title="Settings" section="settings" loading>
      <FacultyLoading message="Loading faculty settings…" shape="form" />
    </FacultyWorkspace>
  );
}
