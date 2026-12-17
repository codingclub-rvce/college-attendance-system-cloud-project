import Link from "next/link";
import { notFound } from "next/navigation";
import { facultyPageSession } from "@/lib/server/faculty-page";
import { AttendeeDetails } from "@/features/classes/attendee-details";
import { classAttendance } from "@/features/classes/class-attendance.server";
import {
  ClassNotFoundError,
  getClassDetail,
  InvalidRequestError,
} from "@/features/classes/classes.server";
import { isValidUuid } from "@/features/classes/contracts";
import { FacultyWorkspace } from "@/app/faculty/faculty-workspace";
import { Reveal } from "@/app/faculty/faculty-feedback";
import { ButtonLink } from "@/features/faculty-ui/button";
import { Pagination } from "@/features/faculty-ui/pagination";
import { ArrowLeftIcon, PencilSimpleIcon, ScanIcon } from "@/features/faculty-ui/icons";

export const dynamic = "force-dynamic";

const checkInTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

const SOURCES: Record<string, string> = {
  usn_entry: "Typed USN",
  student_id_ocr: "Card OCR",
  student_id_barcode: "Card barcode",
};

export default async function ClassAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await facultyPageSession();
  const { classId } = await params;
  if (!isValidUuid(classId)) notFound();
  const sp = await searchParams;
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;

  let classSession;
  try {
    ({ classSession } = await getClassDetail(token, classId));
  } catch (error) {
    if (error instanceof ClassNotFoundError) notFound();
    throw error;
  }

  let page;
  let invalidPage = false;
  try {
    page = await classAttendance(token, classId, cursor);
  } catch (error) {
    if (error instanceof InvalidRequestError) invalidPage = true;
    else throw error;
  }

  return (
    <FacultyWorkspace title={`${classSession.title} — Attendance`} section="classes">
      <div className="website-toolbar">
        <div className="website-inline-actions">
          <ButtonLink href="/faculty" icon={ArrowLeftIcon} fx="left">
            Classes
          </ButtonLink>
          {classSession.courseId && (
            <ButtonLink href={`/faculty/courses/${classSession.courseId}`}>
              Course schedule
            </ButtonLink>
          )}
        </div>
        <div className="website-toolbar-actions">
          {classSession.state !== "archived" && (
            <>
              <ButtonLink href={`/scan/${classSession.id}`} variant="primary" icon={ScanIcon}>
                Take attendance
              </ButtonLink>
              <ButtonLink href={`/faculty/classes/${classSession.id}/edit`} icon={PencilSimpleIcon}>
                Edit class
              </ButtonLink>
            </>
          )}
        </div>
      </div>

      {page && (
        <Reveal className="report-metrics">
          <div>
            <span>Present (recorded)</span>
            <strong className="num">{page.recorded}</strong>
          </div>
          <div>
            <span>Voided</span>
            <strong className="num">{page.voided}</strong>
          </div>
          <div>
            <span>Session status</span>
            <strong>{classSession.state}</strong>
          </div>
        </Reveal>
      )}

      {invalidPage ? (
        <div className="website-panel">
          <h2>Invalid attendance page</h2>
          <p>Return to the first page to continue reviewing attendees.</p>
          <ButtonLink href={`/faculty/classes/${classId}/attendance`} variant="primary">
            First page
          </ButtonLink>
        </div>
      ) : !page || page.items.length === 0 ? (
        <div className="website-panel website-empty">
          <h2>No check-ins recorded yet</h2>
          <p>
            Open the scanner for this class to record attendance with the college ID card camera or
            typed USN.
          </p>
        </div>
      ) : (
        <Reveal className="website-panel website-table-scroll">
          <table className="website-table event-attendee-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>USN</th>
                <th>Branch &amp; Sem</th>
                <th>Checked in (IST)</th>
                <th>Method</th>
                <th>State</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={`/faculty/students/${row.student_id}`}>{row.full_name}</Link>
                  </td>
                  <td>{row.usn ?? row.card_student_id}</td>
                  <td>
                    {row.department ?? "Not set"}
                    {row.semester ? ` · Sem ${row.semester}` : ""}
                    {row.section ? ` (${row.section})` : ""}
                  </td>
                  <td>{checkInTime.format(new Date(row.checked_in_at))}</td>
                  <td>{SOURCES[row.input_method] ?? row.input_method}</td>
                  <td>
                    <span
                      className={`event-badge event-badge-${row.state === "recorded" ? "open" : "closed"}`}
                    >
                      {row.state}
                    </span>
                  </td>
                  <td>
                    <AttendeeDetails name={row.full_name}>
                      <dl className="event-meta">
                        <div>
                          <dt>USN / ID</dt>
                          <dd>{row.usn ?? row.card_student_id}</dd>
                        </div>
                        <div>
                          <dt>Card Student ID</dt>
                          <dd>{row.card_student_id}</dd>
                        </div>
                        <div>
                          <dt>Academic info</dt>
                          <dd>
                            {row.department ?? "Not set"} ·{" "}
                            {row.semester ? `Sem ${row.semester}` : "Sem ?"} ·{" "}
                            {row.section ? `Sec ${row.section}` : "Sec ?"}
                          </dd>
                        </div>
                        <div>
                          <dt>Contact</dt>
                          <dd>
                            {row.email ?? "No email"} · {row.phone ?? "No phone"}
                          </dd>
                        </div>
                        <div>
                          <dt>Recorded by</dt>
                          <dd>{row.operator_label}</dd>
                        </div>
                        <div>
                          <dt>Student record status</dt>
                          <dd>
                            At check-in: {row.student_status_at_checkin} · Current:{" "}
                            {row.student_archived ? "archived" : row.current_status}
                          </dd>
                        </div>
                      </dl>
                    </AttendeeDetails>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
      )}

      {(cursor || page?.nextCursor) && (
        <Pagination
          label="Class attendance pages"
          first={cursor ? `/faculty/classes/${classId}/attendance` : undefined}
          next={
            page?.nextCursor
              ? `/faculty/classes/${classId}/attendance?cursor=${encodeURIComponent(page.nextCursor)}`
              : undefined
          }
        />
      )}
    </FacultyWorkspace>
  );
}
