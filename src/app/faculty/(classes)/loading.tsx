import { FacultyWorkspace } from "../faculty-workspace";
import { FacultyLoading } from "../faculty-feedback";

export default function LoadingFacultyClasses() {
  return (
    <FacultyWorkspace title="Classes" section="classes" loading>
      <FacultyLoading message="Loading classes and schedule…" shape="cards" />
    </FacultyWorkspace>
  );
}
