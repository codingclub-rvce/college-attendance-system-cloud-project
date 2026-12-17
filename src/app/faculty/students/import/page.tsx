import { ButtonLink } from "@/features/faculty-ui/button";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { ImportForm } from "@/features/students/import-form";
import { FacultyWorkspace } from "../../faculty-workspace";
import { ArrowLeftIcon } from "@/features/faculty-ui/icons";

export const dynamic = "force-dynamic";

export default async function ImportStudentsPage() {
  await facultyPageSession();
  return (
    <FacultyWorkspace title="Import student roster" section="students" shape="form">
      <div className="website-toolbar">
        <ButtonLink href="/faculty/students" icon={ArrowLeftIcon} fx="left">
          Back to students
        </ButtonLink>
      </div>
      <section className="website-panel">
        <ImportForm />
      </section>
    </FacultyWorkspace>
  );
}
