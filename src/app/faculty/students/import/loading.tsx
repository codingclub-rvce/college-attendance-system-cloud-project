import { FacultyWorkspace } from "../../faculty-workspace";
import { FacultyLoading } from "../../faculty-feedback";

export default function LoadingImportStudents() {
  return (
    <FacultyWorkspace title="Import student roster" section="students" loading>
      <FacultyLoading message="Loading import form…" shape="form" />
    </FacultyWorkspace>
  );
}
