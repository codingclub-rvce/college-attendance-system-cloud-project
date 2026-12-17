import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AttendanceCheckIn } from "@/features/attendance/attendance-check-in";
import { ClassNotFoundError, getClassDetail } from "@/features/classes/classes.server";
import { isValidUuid } from "@/features/classes/contracts";
import { FacultyStartAttendance } from "@/features/scanner-access/faculty-start-attendance";
import {
  readScannerSession,
  scannerCookieName,
} from "@/features/scanner-access/scanner-access.server";
import { ScannerUnlockForm } from "@/features/scanner-access/scanner-unlock-form";
import { getFacultyAuthConfig } from "@/lib/server/faculty-auth-config";
import { optionalFacultySession } from "@/lib/server/faculty-page";

export const dynamic = "force-dynamic";

export default async function ScanClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  if (!isValidUuid(classId)) notFound();

  const faculty = await optionalFacultySession();
  if (faculty) {
    let detail;
    try {
      detail = await getClassDetail(faculty.token, classId);
    } catch (error) {
      if (error instanceof ClassNotFoundError) notFound();
      throw error;
    }

    const { classSession, editToken } = detail;
    if (classSession.state === "open") {
      return (
        <AttendanceCheckIn
          classId={classId}
          classTitle={classSession.title}
          courseCode={classSession.courseCode}
          room={classSession.room}
          isFaculty
        />
      );
    }
    if (classSession.state === "scheduled") {
      return (
        <FacultyStartAttendance
          classId={classId}
          classTitle={classSession.title}
          courseCode={classSession.courseCode}
          room={classSession.room}
          editToken={editToken}
        />
      );
    }

    return (
      <main className="sx verify-theme">
        <div className="sx-main verify-page-shell">
          <div className="verify-panel">
            <h1 className="result-heading">{classSession.title}</h1>
            <p className="result-subtext">
              This class is currently <strong>{classSession.state}</strong>, so attendance scanning
              is disabled. Reopen attendance in Edit Class if needed.
            </p>
            <div className="verify-result-actions">
              <Link className="sx-primary" href={`/faculty/classes/${classId}/attendance`}>
                View attendance
              </Link>
              <Link className="sx-secondary" href={`/faculty/classes/${classId}/edit`}>
                Edit class
              </Link>
              <Link className="sx-secondary" href="/faculty">
                Back to calendar
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const secure = new URL(getFacultyAuthConfig().NEXT_PUBLIC_APP_URL).protocol === "https:";
  const token = (await cookies()).get(scannerCookieName(secure, classId))?.value;
  const scanner = token ? await readScannerSession(classId, token) : null;

  if (scanner) {
    return (
      <AttendanceCheckIn
        classId={classId}
        classTitle={scanner.classTitle}
        courseCode={scanner.courseCode}
        room={scanner.room}
      />
    );
  }

  return <ScannerUnlockForm classId={classId} />;
}
