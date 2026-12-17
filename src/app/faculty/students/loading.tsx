import { FacultyWorkspace } from "../faculty-workspace";
import { FacultyLoading } from "../faculty-feedback";

export default function LoadingStudents() {
  return (
    <FacultyWorkspace title="Students" section="students" loading>
      <FacultyLoading message="Loading students…" shape="students" />
    </FacultyWorkspace>
  );
}
