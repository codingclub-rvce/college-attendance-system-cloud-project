import { notFound } from "next/navigation";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { ClassNotFoundError, getClassDetail } from "@/features/classes/classes.server";
import { isValidUuid } from "@/features/classes/contracts";
import { CreateClassForm } from "@/features/classes/create-class-form";
import { DeleteClass } from "@/features/classes/delete-class";
import { ClassScannerPanel } from "@/features/scanner-access/class-scanner-controls";
import { FacultyWorkspace } from "@/app/faculty/faculty-workspace";
import { ButtonLink } from "@/features/faculty-ui/button";
import { ArrowLeftIcon, ListChecksIcon } from "@/features/faculty-ui/icons";

export const dynamic = "force-dynamic";

export default async function EditClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { token } = await facultyPageSession();
  const { classId } = await params;
  if (!isValidUuid(classId)) notFound();

  let detail;
  try {
    detail = await getClassDetail(token, classId);
  } catch (error) {
    if (error instanceof ClassNotFoundError) notFound();
    throw error;
  }

  return (
    <FacultyWorkspace title={`Edit ${detail.classSession.title}`} section="classes">
      <div className="website-toolbar">
        <ButtonLink href="/faculty" icon={ArrowLeftIcon} fx="left">
          Classes
        </ButtonLink>
        <div className="website-toolbar-actions">
          <ButtonLink href={`/faculty/classes/${classId}/attendance`} icon={ListChecksIcon}>
            Attendance roster
          </ButtonLink>
        </div>
      </div>

      <div className="website-panel stack-grid">
        <h2>Class schedule &amp; room</h2>
        <CreateClassForm initial={detail} />
      </div>

      <div className="website-panel stack-grid">
        <h2>Scanner access, QR code &amp; state</h2>
        <ClassScannerPanel classId={classId} state={detail.classSession.state} />
      </div>

      {detail.classSession.state !== "archived" && (
        <div className="website-panel website-danger-zone stack-grid">
          <h2>Archive class session</h2>
          <p className="website-muted">
            Archiving hides this session from active calendars and disables scanning while keeping
            all existing attendance records for reporting.
          </p>
          <div>
            <DeleteClass classId={classId} title={detail.classSession.title} />
          </div>
        </div>
      )}
    </FacultyWorkspace>
  );
}
