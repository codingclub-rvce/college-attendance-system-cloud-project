import { FacultyWorkspace } from "../../faculty-workspace";
import { FacultyLoading } from "../../faculty-feedback";

export default function LoadingStudentDetail() {
  return (
    <FacultyWorkspace title="Student record" section="students" loading>
      <FacultyLoading message="Loading student profile…" shape="profile" />
    </FacultyWorkspace>
  );
}
