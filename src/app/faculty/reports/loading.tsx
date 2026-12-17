import { FacultyWorkspace } from "../faculty-workspace";
import { FacultyLoading } from "../faculty-feedback";

export default function LoadingReports() {
  return (
    <FacultyWorkspace title="Reports" section="reports" loading>
      <FacultyLoading message="Loading attendance reports…" shape="report" />
    </FacultyWorkspace>
  );
}
