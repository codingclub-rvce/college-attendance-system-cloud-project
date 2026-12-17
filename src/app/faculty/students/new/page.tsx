import { ButtonLink } from "@/features/faculty-ui/button";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { StudentForm } from "@/features/students/student-form";
import { FacultyWorkspace } from "../../faculty-workspace";
import { ArrowLeftIcon } from "@/features/faculty-ui/icons";

export const dynamic = "force-dynamic";

export default async function NewStudentPage() {
  await facultyPageSession();
  return (
    <FacultyWorkspace title="Add student" section="students" shape="form">
      <div className="website-toolbar">
        <ButtonLink href="/faculty/students" icon={ArrowLeftIcon} fx="left">
          Back to students
        </ButtonLink>
      </div>
      <p className="website-muted">
        Add an RVCE student record with their full name, College Student ID, and optional USN,
        department, semester, and section.
      </p>
      <section className="website-panel">
        <StudentForm />
      </section>
    </FacultyWorkspace>
  );
}
