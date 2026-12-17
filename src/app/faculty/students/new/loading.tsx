import { FacultyWorkspace } from "../../faculty-workspace";
import { FacultyLoading } from "../../faculty-feedback";

export default function LoadingNewStudent() {
  return (
    <FacultyWorkspace title="Add student" section="students" loading>
      <FacultyLoading message="Loading student form…" shape="form" />
    </FacultyWorkspace>
  );
}
